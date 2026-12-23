// SPDX-License-Identifier: Apache-2.0
// Every word the pane and the band show.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const L = {
  title: 'Plan run',
  command: "Open the pane of this session's plan run: the track that runs, what waits, what is done",
  needsYou: 'Needs you',
  needYou: (n: number) => (n === 1 ? '1 needs you' : `${n} need you`),
  now: 'Now',
  waiting: 'Waiting',
  ended: 'Finished',
  show: 'Show',
  hide: 'Hide',
  open: 'Open plan run',
  readAgain: 'Read again',
  openFailed: 'The pane could not be opened.',
  none: 'No plan run in this session.',
  noneThen: 'Start one with /method:run-plan and a plan file.',
  unreadable: "The run's state file could not be read.",
  noTracks: 'no tracks yet',
  progress: 'Tracks done',
  parked: "parked, see the plan's open questions",
  halt: "halted, see the run's report",
  answer: 'answer it in this session',
  noText: 'A question with no text',
  learnings: 'Write down what the run taught',
  learningsThen: 'every track is done; learnings are not routed',
  after: (first: string, more: number) => (more > 0 ? `after ${first} and ${more} more` : `after ${first}`),
  updated: (at: string) => `updated ${at}`,
  done: (done: number, total: number) => `${done} of ${plural(total, 'track', 'tracks')} done`,
  finished: (n: number) => plural(n, 'finished track', 'finished tracks'),
  commits: (n: number) => plural(n, 'commit', 'commits'),
  status: { running: 'running', done: 'done', parked: 'parked', waiting: 'waiting', runnable: 'ready', halt: 'halted' } as Record<string, string>,
}
