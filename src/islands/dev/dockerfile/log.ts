/** A streamed log kept to its last MAX_LINES lines (a bare \r rewinds the current line). */
export const MAX_LINES = 2000;

export function appendLog(state: { lines: string[]; partial: string }, chunk: string): string {
  for (const piece of chunk.split(/(\r?\n|\r)/)) {
    if (piece === '\r') state.partial = '';
    else if (piece === '\n' || piece === '\r\n') { state.lines.push(state.partial); state.partial = ''; }
    else state.partial += piece;
  }
  if (state.lines.length > MAX_LINES) state.lines.splice(0, state.lines.length - MAX_LINES);
  return state.lines.concat(state.partial ? [state.partial] : []).join('\n');
}
