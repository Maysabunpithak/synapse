const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** An installation identifier, not an account ID or hardware serial number. */
export function installationId(storage: { read: () => string | null; write: (text: string) => void }, generate: () => string) {
  const saved = storage.read();
  if (saved !== null) {
    const data = JSON.parse(saved);
    if (data?.version !== 1 || typeof data.id !== 'string' || !uuidPattern.test(data.id))
      throw new Error('Invalid saved installation identity');
    return data.id as string;
  }
  const id = generate();
  if (!uuidPattern.test(id)) throw new Error('Invalid generated installation identity');
  storage.write(JSON.stringify({ version: 1, id }));
  return id;
}
