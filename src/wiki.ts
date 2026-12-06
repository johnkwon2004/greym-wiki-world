import data from '../generated/wiki.json';
import type { AreaId, Display, RoomId, V2 } from '../shared/layout';

export interface RoomMeta { id: RoomId; name: string; color: string; intro: string; core: string[] }
export interface WikiDoc {
  id: string; room: RoomId; title: string; summary: string; tags: string[]; related: string[];
  core: boolean; html: string; text: string;
  slot?: { type: Display; u: number; v: number; face: V2 };
}
export interface WikiData { lobby: { name: string; color: string; intro: string }; rooms: RoomMeta[]; docs: WikiDoc[] }

export const wiki = data as unknown as WikiData;
export const docById = new Map(wiki.docs.map((d) => [d.id, d]));
export const roomMeta = (id: AreaId) => (id === 'lobby' ? { id, ...wiki.lobby, core: [] as string[] } : wiki.rooms.find((r) => r.id === id)!);
