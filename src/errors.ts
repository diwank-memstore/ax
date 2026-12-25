// The name people type. New messages and help take it from here.
export const program = 'jibe'

// A failure we expect, with a message that says what to do next. The CLI prints
// that message alone. Anything else keeps its type, so a bug still looks like one.
export class KnownError extends Error {}
