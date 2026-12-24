import { createClient } from '@supabase/supabase-js';

/* Read configuration from environment variables (see .env.example).
   The public anonymous key is protected by Supabase row-level security. */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://zmvnjtxdmgjvvortnejj.supabase.co';
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inptdm5qdHhkbWdqdnZvcnRuZWpqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NDM3NDIsImV4cCI6MjEwNDUxOTc0Mn0.C2qA_PTz3_3_DGT_d8IrzsEgSG5NVUlw2rQMj2D2y70';

export const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* Paginate at Supabase's 1,000-row limit so query results are never silently truncated. */
export async function fetchAllRows(createQuery, pageSize = 1000) {
  const allRows = [];
  for (let startIndex = 0; ; startIndex += pageSize) {
    const { data: pageRows, error: queryError } = await createQuery().range(startIndex, startIndex + pageSize - 1);
    if (queryError) return { data: null, error: queryError };
    allRows.push(...pageRows);
    if (pageRows.length < pageSize) return { data: allRows, error: null };
  }
}
