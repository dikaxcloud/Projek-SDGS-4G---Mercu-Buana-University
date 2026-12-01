import { supabase } from '../../lib/supabase'

async function call(name, params = {}) {
  const { data, error } = await supabase.rpc(name, params)
  if (error) throw error
  return data
}

export async function createServiceRequest(values) {
  if (!supabase) return { status: 'submitted', request_id: `demo-request-${Date.now()}` }
  return call('create_my_community_service_request', { p_title: values.title, p_category: values.category, p_description: values.description })
}

export async function listMyServiceRequests() {
  if (!supabase) return []
  return await call('list_my_community_service_requests') ?? []
}

export async function listCommunityActivities() {
  if (!supabase) return []
  const activities = await call('list_public_community_health_activities') ?? []
  const cutoff = new Date(Date.now() - 10 * 1000)
  return activities.filter((activity) => activity.ends_at && new Date(activity.ends_at) > cutoff)
}

export async function deleteMyCommunityServiceRequest(requestId) {
  if (!supabase || !requestId) throw new Error('Permintaan tidak dapat dihapus.')
  const { data, error } = await supabase.rpc('delete_my_community_service_request', { p_request_id: requestId })
  if (error) {
    const message = error.message || ''
    if (message.includes('delete_my_community_service_request')) {
      throw new Error('Layanan hapus belum tersedia. Silakan hubungi petugas desa.')
    }
    if (message.includes('hanya dapat dihapus setelah status Selesai')) {
      throw new Error('Permintaan hanya dapat dihapus setelah status Selesai.')
    }
    throw error
  }
  return data
}
