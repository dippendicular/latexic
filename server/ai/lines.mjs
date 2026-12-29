/** The lines of a response, as they arrive. */
export async function* linesOf(response) {
  const text = new TextDecoder();
  let rest = '';
  for await (const part of response.body) {
    rest += text.decode(part, { stream: true });
    const lines = rest.split(/\r?\n/);
    rest = lines.pop();
    yield* lines;
  }
  if (rest) yield rest;
}
