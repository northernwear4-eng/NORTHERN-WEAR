import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, Search, Users } from 'lucide-react';
import { ROLE_LABELS, ROLES } from '@northwear/shared/constants';
import { adminApi, qk } from '@/lib/endpoints';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/hooks/useAuth';
import { Seo } from '@/components/layout/Seo';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Table } from '@/components/ui/Table';
import s from './admin.module.scss';

const toCsv = (rows) => {
  const head = ['Name', 'Email', 'Phone', 'Roles', 'Verified', 'Joined'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [head, ...rows.map((u) => [u.name, u.email, u.phone, u.roles.join(' '), u.emailVerified ? 'yes' : 'no', formatDate(u.createdAt)])]
    .map((r) => r.map(esc).join(','))
    .join('\n');
};

function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function RoleEditor({ user, onClose }) {
  const { user: me } = useAuth();
  const queryClient = useQueryClient();
  const [roles, setRoles] = useState(user.roles);
  const isSelf = me.id === user.id;

  const mutation = useMutation({
    mutationFn: (next) => adminApi.updateRoles(user.id, next),
    // Optimistic: update every cached users page, roll back on error.
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: ['admin', 'users'] });
      const snapshots = queryClient.getQueriesData({ queryKey: ['admin', 'users'] });
      snapshots.forEach(([key, data]) => {
        if (data) queryClient.setQueryData(key, { ...data, data: data.data.map((u) => (u.id === user.id ? { ...u, roles: next } : u)) });
      });
      return { snapshots };
    },
    onError: (err, _next, ctx) => {
      ctx?.snapshots.forEach(([key, data]) => queryClient.setQueryData(key, data));
      setRoles(user.roles);
      toast.error(err.fields?.roles || err.message);
    },
    onSuccess: () => {
      toast.success(`Roles updated for ${user.name}.`);
      queryClient.invalidateQueries({ queryKey: qk.adminStats });
      onClose();
    },
  });

  const toggle = (r) => setRoles((cur) => (cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r]));
  const changed = [...roles].sort().join() !== [...user.roles].sort().join();

  return (
    <div className={s.drawerBody}>
      <div className={s.person}>
        <Avatar name={user.name} size={56} />
        <div>
          <p className={s.personName}>{user.name}</p>
          <p className={s.muted}>{user.email}</p>
          {user.phone && <p className={s.muted}>{user.phone}</p>}
        </div>
      </div>
      <dl className={s.facts}>
        <div>
          <dt>Joined</dt>
          <dd>{formatDate(user.createdAt)}</dd>
        </div>
        <div>
          <dt>Last sign-in</dt>
          <dd>{user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Never'}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user.emailVerified ? 'Verified' : 'Not confirmed'}</dd>
        </div>
      </dl>
      <fieldset className={s.roleSet}>
        <legend>Roles</legend>
        {ROLES.values.map((r) => (
          <Checkbox
            key={r}
            label={ROLE_LABELS[r]}
            checked={roles.includes(r)}
            disabled={isSelf && r === 'admin'}
            description={isSelf && r === 'admin' ? "You can't remove your own admin access." : undefined}
            onChange={() => toggle(r)}
          />
        ))}
      </fieldset>
      <div className={s.drawerActions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={() => mutation.mutate(roles)} disabled={!changed || roles.length === 0} loading={mutation.isPending}>
          Save roles
        </Button>
      </div>
    </div>
  );
}

export default function UsersPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounced(q);
  const page = Number(params.get('page') || 1);
  const role = params.get('role') || '';
  const sortParam = params.get('sort') || '-createdAt';
  const [selected, setSelected] = useState(new Set());
  const [editing, setEditing] = useState(null);

  // Keep the URL in step with the search box (shareable, survives refresh).
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (debouncedQ) next.set('q', debouncedQ);
    else next.delete('q');
    if ((params.get('q') || '') !== debouncedQ) {
      next.delete('page');
      setParams(next, { replace: true });
    }
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  // The top-bar search navigates here with ?q=; reflect it in the box.
  useEffect(() => setQ(params.get('q') || ''), [params.get('q')]); // eslint-disable-line react-hooks/exhaustive-deps

  const query = useMemo(() => ({ page, limit: 20, q: params.get('q') || undefined, role: role || undefined, sort: sortParam }), [page, params, role, sortParam]);
  const { data, isLoading, isFetching, isError, refetch } = useQuery({ queryKey: qk.adminUsers(query), queryFn: () => adminApi.users(query), placeholderData: keepPreviousData });

  const setParam = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const sort = { key: sortParam.replace(/^-/, ''), dir: sortParam.startsWith('-') ? 'desc' : 'asc' };
  const rows = data?.data || [];

  const columns = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      cell: (u) => (
        <span className={s.nameCell}>
          <Avatar name={u.name} size={32} />
          <span>
            <span className={s.strong}>{u.name}</span>
            <span className={s.mutedSmall}>{u.email}</span>
          </span>
        </span>
      ),
    },
    { key: 'phone', header: 'Phone', hideable: true, cell: (u) => u.phone || <span className={s.mutedSmall}>–</span> },
    {
      key: 'roles',
      header: 'Roles',
      cell: (u) => (
        <span className={s.badges}>
          {u.roles.map((r) => (
            <Badge key={r} size="sm" tone={r === 'admin' ? 'gold' : r === 'staff' || r === 'tutor' ? 'accent' : 'neutral'}>
              {ROLE_LABELS[r]}
            </Badge>
          ))}
        </span>
      ),
    },
    { key: 'emailVerified', header: 'Email', hideable: true, cell: (u) => (u.emailVerified ? <Badge tone="success" size="sm">Verified</Badge> : <Badge size="sm" tone="outline">Unconfirmed</Badge>) },
    { key: 'lastLoginAt', header: 'Last sign-in', sortable: true, hideable: true, defaultHidden: true, cell: (u) => (u.lastLoginAt ? formatDate(u.lastLoginAt) : '–') },
    { key: 'createdAt', header: 'Joined', sortable: true, hideable: true, cell: (u) => formatDate(u.createdAt) },
  ];

  const exportSelected = (ids) => {
    const chosen = rows.filter((u) => ids.includes(u.id));
    const url = URL.createObjectURL(new Blob([toCsv(chosen)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `north-wear-users-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${chosen.length} ${chosen.length === 1 ? 'person' : 'people'}.`);
  };

  return (
    <div className={s.page}>
      <Seo title="Users & roles" noindex />
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>People</p>
          <h1 className={s.title}>Users & roles</h1>
          <p className={s.muted}>{data ? `${data.meta.total} ${data.meta.total === 1 ? 'person' : 'people'}` : ' '}</p>
        </div>
      </header>

      <div className={s.filters}>
        <Input
          aria-label="Search people"
          placeholder="Search by name, email or phone"
          prefix={<Search size={16} />}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          type="search"
          className={s.searchField}
        />
        <Select aria-label="Filter by role" value={role} onChange={(e) => setParam('role', e.target.value)} placeholder="All roles" options={ROLES.values.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </div>

      {isError ? (
        <EmptyState title="Couldn't load people" description="Check your connection and try again." action={<Button onClick={() => refetch()}>Try again</Button>} />
      ) : (
        <div style={{ opacity: isFetching && !isLoading ? 0.7 : 1, transition: 'opacity 150ms' }}>
          <Table
            caption="Users"
            columns={columns}
            rows={rows}
            loading={isLoading}
            sort={sort}
            onSortChange={({ key, dir }) => setParam('sort', dir === 'desc' ? `-${key}` : key)}
            selectable
            selected={selected}
            onSelectedChange={setSelected}
            bulkActions={(ids) => (
              <Button size="sm" variant="secondary" iconLeft={<Download />} onClick={() => exportSelected(ids)}>
                Export CSV
              </Button>
            )}
            storageKey="admin-users"
            onRowClick={setEditing}
            empty={<EmptyState compact icon={<Users />} title="No one matches" description="Try a different name or clear the role filter." />}
            pagination={data && { ...data.meta, onPageChange: (p) => setParam('page', String(p)) }}
          />
        </div>
      )}

      <Drawer open={!!editing} onClose={() => setEditing(null)} title="Edit roles" width={420}>
        {editing && <RoleEditor key={editing.id} user={editing} onClose={() => setEditing(null)} />}
      </Drawer>
    </div>
  );
}
