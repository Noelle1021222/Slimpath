// Where journal data lives.
//   'local'    — this browser only (IndexedDB). No login, no Supabase connection.
//   'supabase' — the cloud database with email/password login.
// To go back to the cloud, change this to 'supabase' and redeploy.
export const STORAGE_MODE = 'local';
