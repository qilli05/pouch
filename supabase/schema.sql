create table if not exists budget_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Budget',
  start_date date not null default current_date,
  months int not null default 4,
  amount numeric(12,2) not null,
  created_at timestamptz not null default now()
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_id uuid not null references budget_periods(id) on delete cascade,
  amount numeric(12,2) not null,
  category text not null default 'Other',
  note text,
  spent_at date not null default current_date,
  created_at timestamptz not null default now()
);

alter table budget_periods enable row level security;
alter table expenses enable row level security;

create policy "own periods" on budget_periods
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own expenses" on expenses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index if not exists expenses_period_idx on expenses(period_id);
