# Worked example: writing an ADR (not executable)

**D7: Client-generated UUID for every capture item** (Accepted, 2026-12-10)
- **Context:** uploads get interrupted between sets, and retries must not duplicate items or media.
- **Decision:** generate the UUID on the device at capture. Use it as the DB primary key and in the storage path. The server upserts.
- **Consequences:** idempotent retries. The client must persist the UUID in the outbox. RLS must stop a client writing another client's ID (enforced by `client_id = auth.uid()`).
- **Alternatives rejected:** a server-assigned ID (needs a round-trip before the upload, which fails offline).
