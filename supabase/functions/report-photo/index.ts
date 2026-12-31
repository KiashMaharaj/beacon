import { handler } from './handler.ts';
import { clean } from './image.ts';
Deno.serve(
  handler(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    clean,
    fetch,
    Deno.env.get('PRIVATE_REPORT_CARDS') === '1' ? raw => clean(raw, 480) : undefined,
  ),
);
