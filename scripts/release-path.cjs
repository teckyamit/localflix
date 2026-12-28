// Allow validation beside a running prior release without replacing its files.
module.exports = process.env.LOCALFLIX_RELEASE_DIR || (process.env.LOCALFLIX_SIDE_BY_SIDE === '1' ? 'release/phase2.1' : 'release');
