# Signed welcome delivery

Use the paired cutover in RELEASE-CANDIDATE.md. Only the reviewed database sender signs a minimal profile insert. The function checks the signature and freshness before claiming a committed row through the service-only RPC. Never install a second webhook, forward a profile payload, or use the retired optional shared header. Use isolated sink transports for rehearsal. No live email is authorised by this change.
