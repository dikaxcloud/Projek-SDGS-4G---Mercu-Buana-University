-- Community Services — hapus permintaan warga (status Selesai), RLS aman.
-- Fitur baru: warga hanya bisa menghapus permintaan miliknya sendiri dan khusus status Selesai.
-- Hapus baris data permanen (data di backend juga berkurang, tidak diarsipkan lagi).

create or replace function public.delete_my_community_service_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_citizen_id uuid; v_deleted uuid;
begin
  select la.citizen_id into v_citizen_id
  from public.community_service_requests r
  join public.linked_accounts la on la.citizen_id = r.citizen_id
  where r.request_id = p_request_id
  limit 1;

  if v_citizen_id is null then
    raise exception using errcode = '22023', message = 'Permintaan tidak ditemukan.';
  end if;

  delete from public.community_service_requests
  where request_id = p_request_id and citizen_id = v_citizen_id and status = 'completed'
  returning request_id into v_deleted;

  if v_deleted is null then
    raise exception using errcode = '22023', message = 'Permintaan hanya dapat dihapus setelah status Selesai.';
  end if;

  return jsonb_build_object('deleted_id', v_deleted);
end;
$$;

revoke all on function public.delete_my_community_service_request(uuid) from anon, public;
grant execute on function public.delete_my_community_service_request(uuid) to authenticated;
