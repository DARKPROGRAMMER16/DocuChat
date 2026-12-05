-- Extensions
create extension if not exists vector with schema extensions;

-- Enums
create type public.document_status as enum ('processing', 'ready', 'failed');
create type public.message_role    as enum ('user', 'assistant');
create type public.message_status  as enum ('complete', 'stopped', 'error');

-- Documents
create table public.documents (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users(id) on delete cascade,
  title              text not null check (char_length(title) between 1 and 120),
  original_filename  text not null,
  storage_path       text not null,
  file_size_bytes    integer not null,
  page_count         integer not null default 0,
  chunk_count        integer not null default 0,
  status             public.document_status not null default 'processing',
  error_code         text,
  error_message      text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index documents_user_created_idx on public.documents (user_id, created_at desc);

-- Chunks (vector store)
create table public.chunks (
  id           bigint generated always as identity primary key,
  document_id  uuid not null references public.documents(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  chunk_index  integer not null,
  page_number  integer not null,          -- 1-based
  content      text not null,
  token_estimate integer not null default 0,
  embedding    extensions.vector(384) not null,
  created_at   timestamptz not null default now(),
  unique (document_id, chunk_index)
);
create index chunks_document_idx on public.chunks (document_id);
-- Deliberately no HNSW/IVFFlat index: see TRD D4.

-- Messages
create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  role         public.message_role not null,
  content      text not null,
  citations    jsonb not null default '[]'::jsonb,
  status       public.message_status not null default 'complete',
  reply_to     uuid references public.messages(id) on delete set null,  -- assistant → user msg
  model        text,
  latency_ms   integer,
  created_at   timestamptz not null default now()
);
create index messages_document_created_idx on public.messages (document_id, created_at, id);

-- Daily usage counter
create table public.usage_daily (
  user_id        uuid not null references auth.users(id) on delete cascade,
  day            date not null,
  message_count  integer not null default 0,
  primary key (user_id, day)
);

-- updated_at trigger
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

create trigger documents_set_updated_at before update on public.documents
for each row execute function public.set_updated_at();

-- Row Level Security (defense in depth; the backend connects as a privileged role)
alter table public.documents   enable row level security;
alter table public.chunks      enable row level security;
alter table public.messages    enable row level security;
alter table public.usage_daily enable row level security;

create policy "own documents" on public.documents
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own chunks" on public.chunks
  for select to authenticated using (user_id = auth.uid());
create policy "own messages" on public.messages
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own usage" on public.usage_daily
  for select to authenticated using (user_id = auth.uid());

-- Storage bucket (private) and policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pdfs', 'pdfs', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy "read own pdfs" on storage.objects
  for select to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
