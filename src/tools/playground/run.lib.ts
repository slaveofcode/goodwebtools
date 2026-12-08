/** Command to run a scratchpad file in the Linux engine, or null when it is not a runnable script. */
export function runCommandFor(fileName: string): { cmd: string; args: string[] } | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.py')) return { cmd: 'python3', args: [fileName] };
  if (lower.endsWith('.sh')) return { cmd: 'sh', args: [fileName] };
  return null;
}
