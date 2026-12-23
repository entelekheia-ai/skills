// SPDX-License-Identifier: Apache-2.0
// Every word the pane and the band show, by the plugin's `language` option.

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const en = {
  needsYou: 'Needs you',
  needYou: (n: number) => (n === 1 ? '1 needs you' : `${n} need you`),
  now: 'Now',
  ended: 'Finished',
  show: 'Show',
  hide: 'Hide',
  openFailed: 'The pane could not be opened.',
  status: { running: 'running', done: 'done', failed: 'failed', stopped: 'stopped' } as Record<string, string>,
  agents: {
    title: 'Agents',
    command: "Open the pane of this session's subagents: who spawned whom, on which model, at what cost",
    none: 'No subagents in this session yet.',
    count: (n: number) => plural(n, 'agent', 'agents'),
    finished: (n: number) => plural(n, 'finished agent', 'finished agents'),
    failed: 'ended without an answer',
    stopped: 'was stopped',
    wrongModel: (asked: string, ran: string) => `asked for ${asked}, runs on ${ran}`,
    ranOther: (asked: string, ran: string) => `asked for ${asked}, ran on ${ran}`,
    otherModel: (n: number) => `${n} on another model than asked`,
    context: (pct: number) => `context ${pct}%`,
    steps: (n: number) => plural(n, 'step', 'steps'),
    allDone: 'All agents finished',
    open: 'Open agents',
    dismiss: 'Hide',
    roles: {
      reviewer: 'reviewer', builder: 'builder', reader: 'reader', runner: 'runner', lead: 'lead',
      miner: 'miner', author: 'author', strategist: 'strategist', generic: 'generic',
    } as Record<string, string>,
  },
}
export type Strings = typeof en

const pt: Strings = {
  needsYou: 'Precisa de você',
  needYou: n => (n === 1 ? '1 precisa de você' : `${n} precisam de você`),
  now: 'Agora',
  ended: 'Terminados',
  show: 'Mostrar',
  hide: 'Ocultar',
  openFailed: 'Não foi possível abrir o painel.',
  status: { running: 'rodando', done: 'pronto', failed: 'falhou', stopped: 'parado' },
  agents: {
    title: 'Agentes',
    command: 'Abre o painel dos subagentes da sessão: quem lançou quem, em qual modelo e a que custo',
    none: 'Nenhum subagente nesta sessão ainda.',
    count: n => plural(n, 'agente', 'agentes'),
    finished: n => plural(n, 'agente terminado', 'agentes terminados'),
    failed: 'terminou sem resposta',
    stopped: 'foi parado',
    wrongModel: (asked, ran) => `pediu ${asked}, roda no ${ran}`,
    ranOther: (asked, ran) => `pediu ${asked}, rodou no ${ran}`,
    otherModel: n => `${n} em modelo diferente do pedido`,
    context: pct => `contexto ${pct}%`,
    steps: n => plural(n, 'passo', 'passos'),
    allDone: 'Todos os agentes terminaram',
    open: 'Abrir agentes',
    dismiss: 'Ocultar',
    roles: {
      reviewer: 'revisor', builder: 'construtor', reader: 'leitor', runner: 'executor', lead: 'líder',
      miner: 'minerador', author: 'autor', strategist: 'estrategista', generic: 'genérico',
    },
  },
}

export const STRINGS: Record<string, Strings> = { en, 'pt-BR': pt }
