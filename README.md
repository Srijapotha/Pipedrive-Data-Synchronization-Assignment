# Pipedrive Data Synchronization – Solution

This is a clean implementation for the assignment. It focuses on a single exported function: `syncPdPerson()` and a tiny CLI that runs it.

## Quick start

1. Copy `.env.example` to `.env` and set your values:
   ```ini
   PIPEDRIVE_API_KEY=...
   PIPEDRIVE_COMPANY_DOMAIN=acme
   ```

2. Install deps:
   ```bash
   npm i
   # or
   pnpm i
   ```

3. Run:
   ```bash
   npm start
   # or
   pnpm start
   ```

The app will:
- Read `mappings/mappings.json` and `mappings/inputData.json`
- Build a Pipedrive Person payload using the mappings
- Search for a person by **name** (from the mapping)
- If found → PATCH (update)
- If not found → POST (create)
- Return the full Person object from the API

### Edge cases handled

1. **Missing or blank name**  
   - We extract the `name` from whichever mapping entry maps to `pipedriveKey: "name"`.  
   - If it's missing/blank, we throw a clear error before any API calls.

2. **Duplicates on search (multiple persons with same name)**  
   - If multiple people are returned, we try to disambiguate using mapped `emails` and `phones` (if provided).  
   - If still ambiguous, we pick the **first exact, case-insensitive match** and log a warning.

3. **Rate limiting / transient network errors**  
   - Retries with exponential backoff for 429 (honoring `retry-after` header if present) and for 5xx/ETIMEDOUT/ECONNRESET.  
   - Non-retryable 4xx errors are surfaced with a meaningful message.

> Notes
> - Uses **API v2** endpoints: `/api/v2/persons`, `/api/v2/persons/{id}`, `/api/v2/persons/search`.
> - For `emails` and `phones`, we accept strings or arrays. Everything is normalized into arrays as per v2 docs.
> - The code is modular and well-typed. See inline comments for details.

