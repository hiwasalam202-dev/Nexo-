-- VYRO AI starter schema. Run this in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  avatar_url text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username)
  values (new.id, left(coalesce(nullif(split_part(new.email, '@', 1), ''), 'creator'), 20) || '_' || left(new.id::text, 5))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_vyro on auth.users;
create trigger on_auth_user_created_vyro after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.creations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_type text not null check (media_type in ('video','image')),
  prompt text not null,
  media_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now()
);

create table if not exists public.community_likes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.creations enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_likes enable row level security;
alter table public.community_comments enable row level security;

drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public" on public.profiles for select using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users read own creations" on public.creations;
create policy "Users read own creations" on public.creations for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users save own creations" on public.creations;
create policy "Users save own creations" on public.creations for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users delete own creations" on public.creations;
create policy "Users delete own creations" on public.creations for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Community posts are readable" on public.community_posts;
create policy "Community posts are readable" on public.community_posts for select using (true);
drop policy if exists "Signed in users create posts" on public.community_posts;
create policy "Signed in users create posts" on public.community_posts for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Authors delete own posts" on public.community_posts;
create policy "Authors delete own posts" on public.community_posts for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Likes are readable" on public.community_likes;
create policy "Likes are readable" on public.community_likes for select using (true);
drop policy if exists "Users like as themselves" on public.community_likes;
create policy "Users like as themselves" on public.community_likes for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users remove own likes" on public.community_likes;
create policy "Users remove own likes" on public.community_likes for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "Comments are readable" on public.community_comments;
create policy "Comments are readable" on public.community_comments for select using (true);
drop policy if exists "Signed in users comment as themselves" on public.community_comments;
create policy "Signed in users comment as themselves" on public.community_comments for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users delete own comments" on public.community_comments;
create policy "Users delete own comments" on public.community_comments for delete to authenticated using (auth.uid() = user_id);

create index if not exists creations_user_created_idx on public.creations(user_id, created_at desc);
create index if not exists community_posts_created_idx on public.community_posts(created_at desc);
create index if not exists community_comments_post_created_idx on public.community_comments(post_id, created_at);

-- Public bucket for reference images used by the video model.
insert into storage.buckets (id, name, public)
values ('vyro-media', 'vyro-media', false)
on conflict (id) do update set public = false;
