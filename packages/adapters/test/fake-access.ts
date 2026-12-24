/** Signs in like Cloudflare Access: it makes signed tokens and publishes the keys to check them. */
export class FakeAccess {
  readonly team = "https://team.example";
  readonly audience = "audience";
  /** How often the keys were asked for. */
  asked = 0;
  #id = 0;
  #pair: CryptoKeyPair | null = null;

  /** Replaces the key, as Cloudflare does now and then. */
  async changeKey(): Promise<void> {
    this.#id += 1;
    this.#pair = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["sign", "verify"],
    );
  }

  /** Answers the address where Cloudflare publishes its keys. */
  async certs(): Promise<Response> {
    this.asked += 1;
    const key = await crypto.subtle.exportKey("jwk", (await this.#keys()).publicKey);
    return Response.json({ keys: [{ ...key, kid: String(this.#id), use: "sig" }], public_certs: [] });
  }

  async token(claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}): Promise<string> {
    const { privateKey } = await this.#keys();
    const now = Math.floor(Date.now() / 1000);
    const content = [
      { alg: "RS256", kid: String(this.#id), typ: "JWT", ...header },
      { iss: this.team, aud: [this.audience], email: "owner@example.com", iat: now, nbf: now, exp: now + 3600, type: "app", ...claims },
    ].map((part) => Buffer.from(JSON.stringify(part)).toString("base64url")).join(".");
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(content));
    return `${content}.${Buffer.from(signature).toString("base64url")}`;
  }

  async #keys(): Promise<CryptoKeyPair> {
    if (this.#pair === null) await this.changeKey();
    if (this.#pair === null) throw new Error("No key was made");
    return this.#pair;
  }
}
