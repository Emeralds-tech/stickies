/*
 * Supabase project used for optional sync.
 *
 * The anon key is safe to ship in the app: row-level security in the database
 * decides what each signed-in account can read or write. Never put the
 * service_role key here.
 */
window.STICKIES_SYNC_CONFIG = {
  url: 'https://pqswbwiyohrcvzyhouom.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxc3did2l5b2hyY3Z6eWhvdW9tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMjU4MzYsImV4cCI6MjExMjcwMTgzNn0.R9Aee25QSA9EdonEgg0QevUP5oRKegcLdsrDbEV8KLY'
};
