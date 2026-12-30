import { describeTitle, localTitle, type Title } from './course-title';
import type { Source, SourceEntry } from './course-import';
export type LocalLesson = { id: string; filePath: string; title: string; duration?: number | null };
export type Status =
  | 'Confident match'
  | 'Requires review'
  | 'Unmatched'
  | 'Conflict'
  | 'Manual'
  | 'Skipped'
  | 'Invalid';
export type Review = SourceEntry & {
  status: Status;
  reason?: string;
  eligible?: boolean;
  staged?: boolean;
};
export const validEntry = (e: SourceEntry) =>
  !!(e.youtube || e.title.trim()) &&
  !/^\[?(?:deleted|private|unavailable) video\]?$/i.test(e.title.trim());
export const watchUrl = (id: string) =>
  /^[\w-]{11}$/.test(id) ? 'https://www.youtube.com/watch?v=' + id : '';
export const durationClose = (a: number, b?: number | null) =>
  !!a && !!b && Math.abs(a - b) <= Math.max(3, Math.min(10, a * 0.01));

type Candidate = {
  id: string;
  score: number;
  auto: boolean;
  bulk: boolean;
  reason: string;
  offset?: number;
};
export type Plan = {
  choices: Candidate[][];
  identifiers: Record<string, string>;
  overflow: boolean[];
};
type Index = Map<string, number[]>;
const margin = 12;

function evidence(
  a: Title,
  b: Title,
  close: boolean,
  missing: boolean
): Omit<Candidate, 'id'> | undefined {
  const same = !!a.number && a.number === b.number;
  const different = !!a.number && !!b.number && !same;
  if (different && (a.intrinsic || b.intrinsic)) return;
  if (
    a.example !== b.example ||
    a.part !== b.part ||
    a.variant !== b.variant ||
    a.numbers !== b.numbers
  )
    return;
  const exact = a.full === b.full && !!a.full,
    topic = a.topic === b.topic && !!a.topic;
  const operatorLoss = a.operators !== b.operators;
  if (operatorLoss && a.operators.replace(/[=+]/g, '') !== b.operators.replace(/[=+]/g, '')) return;
  if (!operatorLoss && (exact || topic)) {
    if (different) {
      const strong = a.words.size >= 4;
      const auto = strong && close;
      return {
        score: auto ? 170 : 102,
        auto,
        bulk: strong && missing,
        offset: Number(b.number) - Number(a.number),
        reason: auto
          ? 'Numbering offset · same topic and duration'
          : !close && !missing
            ? 'Numbering and duration differ'
            : 'Same topic with a different prefix',
      };
    }
    return {
      score: exact ? 220 : same ? 205 : 185,
      auto: true,
      bulk: false,
      reason: exact ? 'Same normalized title' : same ? 'Same lesson and topic' : 'Same topic',
    };
  }
  if (!a.words.size || !b.words.size || different) return;
  let shared = 0;
  for (const w of a.words) if (b.words.has(w)) shared++;
  const ratio = (2 * shared) / (a.words.size + b.words.size);
  if (ratio < 0.6 || (!close && !missing && ratio < 0.8)) return;
  // A high overlap in boilerplate must not hide two different topic words.
  const subset = shared === Math.min(a.words.size, b.words.size);
  const structured = same && a.intrinsic && a.loose === b.loose;
  const auto =
    close &&
    (structured ||
      (subset && !operatorLoss && ratio >= 0.92 && a.words.size >= 4 && a.number === b.number));
  return {
    score: (auto ? 50 : 0) + Math.round(100 * ratio) + (same ? 6 : 0),
    auto,
    bulk:
      !operatorLoss &&
      subset &&
      ratio >= 0.75 &&
      shared >= 3 &&
      (close || missing) &&
      (same || (!a.number && !b.number)),
    reason:
      !close && !missing
        ? 'Duration differs substantially'
        : structured
          ? 'Same lesson and formula terms'
          : auto
            ? 'Similar title and duration'
            : 'Similar topic · check wording',
  };
}

// Collect the bounded ranked lists once in the worker. Checkbox edits reuse this plan.
export function planCourse(source: Source, items: LocalLesson[]): Plan {
  const ids: Index = new Map(),
    titles: Index = new Map(),
    topics: Index = new Map(),
    numbers: Index = new Map(),
    words: Index = new Map();
  const identifiers: Record<string, string> = Object.create(null);
  function index(map: Index, key: string, i: number) {
    if (!key) return;
    const list = map.get(key);
    if (!list) map.set(key, [i]);
    else if (list.at(-1) !== i) list.push(i);
  }
  const data = items.map((v, i) => {
    const { yt, file } = localTitle(v.filePath),
      label = describeTitle(v.title);
    if (yt) {
      index(ids, yt, i);
      identifiers[v.id] = yt;
    }
    const forms = label.full === file.full ? [file] : [file, label];
    for (const f of forms) {
      index(titles, f.full, i);
      index(topics, f.topic, i);
      index(numbers, f.number, i);
      for (const word of f.words) index(words, word, i);
    }
    return { yt, file, forms };
  });
  const overflow: boolean[] = [];
  const choices = source.entries.map((row, k) => {
    const a = describeTitle(row.title),
      pool = new Set<number>();
    const add = (hits?: number[]) => {
      if (hits) for (const i of hits.slice(0, 101)) pool.add(i);
    };
    const identified = ids.get(row.youtube);
    if (identified) add(identified);
    else {
      add(titles.get(a.full));
      add(topics.get(a.topic));
      add(numbers.get(a.number));
      for (const token of a.words) {
        const hits = words.get(token);
        if (hits && hits.length <= Math.min(100, Math.max(5, items.length * 0.45))) add(hits);
        if (pool.size > 400) break;
      }
    }
    const list: Candidate[] = [];
    for (const i of pool) {
      const { yt, file, forms } = data[i],
        v = items[i],
        id = v.id;
      if (identified) {
        list.push({ id, score: 300, auto: true, bulk: false, reason: 'Matching video ID' });
        continue;
      }
      if (!a.full || (row.youtube && yt && row.youtube !== yt)) continue;
      if (file.number && a.number && file.number !== a.number && (file.intrinsic || a.intrinsic))
        continue;
      const close = durationClose(row.duration, v.duration),
        missing = !row.duration || !v.duration;
      let best: Candidate | undefined;
      for (const f of forms) {
        const hit = evidence(a, f, close, missing);
        if (hit && (!best || hit.score > best.score)) best = { ...hit, id };
      }
      if (best) list.push(best);
    }
    list.sort((x, y) => y.score - x.score || x.id.localeCompare(y.id, 'en'));
    const strongest = identified ?? titles.get(a.full) ?? topics.get(a.topic);
    overflow[k] = (strongest?.length ?? 0) > 100;
    return list.slice(0, 100);
  });
  // Only corroborate an exact, distinctive topic with independent anchors on both sides.
  const anchors = choices.map((list) =>
    list.length === 1 && list[0].auto ? list[0].offset : undefined
  );
  choices.forEach((list, i) => {
    const best = list[0];
    if (list.length !== 1 || !best?.bulk || best.offset === undefined) return;
    if (
      anchors.slice(Math.max(0, i - 3), i).includes(best.offset) &&
      anchors.slice(i + 1, i + 4).includes(best.offset)
    ) {
      best.auto = true;
      best.score = 170;
      best.reason = 'Same topic and nearby numbering offset';
    }
  });
  return { choices, identifiers, overflow };
}

export function resolveCourse(
  entries: SourceEntry[],
  plan: Plan,
  allowed: Set<string>,
  retry = false,
  editing = false
): Review[] {
  const used = new Set<string>(),
    owners = new Map<string, number>();
  // A confirmed occurrence owns its ID even if it isn't the first occurrence.
  const priority = (e: SourceEntry) => (e.local && allowed.has(e.local) ? (e.manual ? 2 : 1) : 0);
  entries.forEach((e, i) => {
    if (!validEntry(e) || !e.youtube) return;
    const old = owners.get(e.youtube);
    if (old === undefined || priority(e) > priority(entries[old])) owners.set(e.youtube, i);
  });
  const rows = entries.map((e, i): Review => {
    const { position, title, youtube, duration } = e;
    const row: Review = { position, title, youtube, duration, status: 'Unmatched' };
    if (!validEntry(e)) return { ...row, status: 'Invalid', reason: 'Unavailable source entry' };
    if (youtube && owners.get(youtube) !== i)
      return {
        ...row,
        status: 'Conflict',
        duplicate: true,
        reason: 'Repeated video ID · plays once',
      };
    if (priority(e)) {
      const id = e.local!;
      const external = plan.identifiers[id];
      const contradiction = !!(
        youtube &&
        ((external && external !== youtube) ||
          (plan.choices[i][0]?.score === 300 && !plan.choices[i].some((x) => x.id === id)))
      );
      return {
        ...row,
        local: id,
        manual: e.manual,
        approved: e.approved,
        staged: editing && (e as Review).staged,
        status: e.manual ? 'Manual' : 'Confident match',
        contradiction: contradiction || undefined,
        reason: contradiction
          ? 'Saved choice conflicts with video ID'
          : e.manual
            ? 'User assignment'
            : plan.choices[i].find((c) => c.id === id)?.reason,
      };
    }
    if (e.skip && !retry) return { ...row, status: 'Skipped', skip: true };
    if (e.hold && !retry) return { ...row, hold: true, reason: 'Marked unmatched' };
    return row;
  });
  // Reserve existing choices before considering any new ones.
  for (const manual of [true, false])
    for (const r of rows) {
      if (!r.local || !!r.manual !== manual) continue;
      if (used.has(r.local)) {
        delete r.local;
        delete r.manual;
        delete r.approved;
        r.status = 'Conflict';
        r.reason = 'Already assigned';
      } else used.add(r.local);
    }
  const pending = rows.flatMap((r, i) => (r.status === 'Unmatched' && !r.hold ? [i] : []));
  const available = (i: number) => plan.choices[i].filter((c) => !used.has(c.id));
  const ambiguous = (list: Candidate[]) =>
    list.length > 1 && list[0].score - list[1].score < margin;
  // Resolve simultaneous claims by evidence tier, never by input order.
  if (!editing) {
    const tiers = new Set<number>();
    for (const i of pending) for (const c of plan.choices[i]) if (c.auto) tiers.add(c.score);
    for (const score of [...tiers].sort((a, b) => b - a)) {
      const claims = new Map<string, number[]>();
      for (const i of pending) {
        if (rows[i].local || plan.overflow[i]) continue;
        const list = available(i),
          best = list[0];
        if (!best?.auto || best.score !== score || ambiguous(list)) continue;
        const group = claims.get(best.id) ?? [];
        group.push(i);
        claims.set(best.id, group);
      }
      for (const [id, group] of claims)
        if (group.length === 1) {
          const i = group[0];
          rows[i] = {
            ...rows[i],
            status: 'Confident match',
            local: id,
            reason: plan.choices[i].find((c) => c.id === id)!.reason,
          };
          used.add(id);
        }
    }
  }
  const competing = new Map<string, Review[]>();
  for (const i of pending) {
    const r = rows[i];
    if (r.local) continue;
    const list = available(i),
      best = list[0];
    if (!best) {
      r.reason = plan.choices[i].length
        ? 'Candidate already assigned'
        : 'No compatible local video';
      continue;
    }
    const conflict = ambiguous(list) || plan.overflow[i];
    r.status = conflict ? 'Conflict' : 'Requires review';
    r.candidates = list.map((c) => c.id);
    r.reason = conflict ? 'Multiple possible matches' : best.reason;
    if (!conflict) {
      r.suggestion = best.id;
      r.eligible = best.bulk || best.auto;
    }
    for (const c of list) {
      if (best.score - c.score >= margin) break;
      const group = competing.get(c.id) ?? [];
      group.push(r);
      competing.set(c.id, group);
    }
  }
  for (const group of competing.values())
    if (group.length > 1)
      for (const r of group) {
        r.status = 'Conflict';
        r.reason = 'Competing assignments · choose manually';
        delete r.suggestion;
        delete r.eligible;
      }
  return rows;
}
export function matchCourse(source: Source, items: LocalLesson[], retry = false) {
  return resolveCourse(
    source.entries,
    planCourse(source, items),
    new Set(items.map((v) => v.id)),
    retry
  );
}

// Explicit review repairs automatic bindings. Background synchronization keeps them.
export function repairSource(source: Source, previous?: Source): Source {
  const byId = new Map<string, SourceEntry>(),
    byKey = new Map<string, SourceEntry>();
  const key = (r: SourceEntry) => JSON.stringify([r.position, r.youtube, r.title, r.duration]);
  for (const e of previous?.entries ?? []) {
    if (!e.manual && !e.skip && !e.hold) continue;
    if (e.youtube) byId.set(e.youtube, e);
    byKey.set(key(e), e);
  }
  return {
    ...source,
    entries: source.entries.map((e) => {
      const old =
        previous === source
          ? e
          : (byKey.get(key(e)) ?? (e.youtube ? byId.get(e.youtube) : undefined));
      const { position, title, youtube, duration } = e;
      const clean = { position, title, youtube, duration };
      if (!old) return clean;
      if (old.manual) return { ...clean, manual: true, local: old.local, approved: old.approved };
      return { ...clean, skip: old.skip, hold: old.hold };
    }),
  };
}
