/// <reference lib="webworker" />
import { think, type Request, type Thought } from './chess-engine.lib';

export type ChessAsk = Request & { id: number };
export interface ChessAnswer { id: number; thought: Thought | null }
self.onmessage = (e: MessageEvent<ChessAsk>) => { const { id, ...q } = e.data; self.postMessage({ id, thought: think(q) } satisfies ChessAnswer); };
