export interface Player {
  id: number
  name: string
  balance: number
  mine: boolean
}

export type Action = 'pay' | 'withdraw' | 'deposit' | 'join'
export interface RoomEvent {
  id: number
  actor: number
  at: number
  type: Action | 'roll'
  to?: number
  dice?: number[]
  amount?: number
}

export interface Room {
  code: string
  initial: number
  version: number
  players: Player[]
  history: RoomEvent[]
}

type Preview = Omit<Room, 'players' | 'history'>
let retry: { signature: string, id: string } | null = null
export const endpoint = (code: string) => './api/rooms' + (code ? '/' + code : '')

export function lookup(code: string): Promise<Room | Preview> {
  return request(code)
}

async function request(code: string, body?: object) {
  const options = { signal: AbortSignal.timeout(10000) };
  if (body) Object.assign(options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await fetch(endpoint(code), options);
  const data = await result.json();
  if (!result.ok) throw new Error(data.error);
  return data;
}

export async function submit(code: string, body: object): Promise<Room> {
  const signature = JSON.stringify([code, body]);
  if (signature !== retry?.signature) {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
    retry = { signature, id };
  }
  const data = await request(code, { ...body, id: retry.id });
  retry = null;
  return data;
}
