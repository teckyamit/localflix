import {
  autoFields,
  parseTable,
  sourceFrom,
  type Source,
  type Table,
  type Mapping,
} from '../../../shared/course-import';
import {
  planCourse,
  repairSource,
  resolveCourse,
  type LocalLesson,
} from '../../../shared/course-match';
self.onmessage = ({
  data,
}: {
  data: {
    file?: File;
    table?: Table;
    mapping?: Mapping;
    existing?: Source;
    retry?: boolean;
    videos: LocalLesson[];
  };
}) => {
  let { table, mapping } = data;
  void (async () => {
    if (data.file) {
      self.postMessage({ progress: 'Reading playlist metadata…' });
      const content = new TextDecoder('utf-8', { fatal: true }).decode(
        await data.file.arrayBuffer()
      );
      self.postMessage({ progress: 'Validating source entries…' });
      table = parseTable(data.file.name, content);
      mapping = autoFields(table.headers);
      if (!mapping.title && !mapping.youtube && !mapping.url) {
        self.postMessage({ table, mapping });
        return;
      }
    }
    self.postMessage({ progress: 'Validating source entries…' });
    let source = table ? sourceFrom(table, mapping!) : data.existing!;
    if (!source) throw Error('Choose a course metadata file.');
    self.postMessage({ progress: 'Comparing local videos…' });
    if (!data.retry) source = repairSource(source, data.existing);
    self.postMessage({ progress: 'Detecting matches…' });
    const plan = planCourse(source, data.videos);
    const review = resolveCourse(
      source.entries,
      plan,
      new Set(data.videos.map((v) => v.id)),
      data.retry
    );
    self.postMessage({ progress: 'Preparing sequence preview…' });
    self.postMessage({
      source,
      review,
      plan,
      table,
      mapping,
    });
  })().catch((error) =>
    self.postMessage({
      error:
        error instanceof SyntaxError
          ? 'Malformed JSON. Check the selected file.'
          : String(error.message).slice(0, 150),
      table,
      mapping,
    })
  );
};
