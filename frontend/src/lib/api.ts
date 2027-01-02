import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || '/api'

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor to add auth token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Clear auth state on unauthorized
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

// Auth API
export const authApi = {
  register: async (name: string, password: string, encryptionKeySalt?: string) => {
    const { data } = await api.post('/auth/register', { name, password, encryptionKeySalt })
    return data
  },
  
  login: async (name: string, password: string) => {
    const { data } = await api.post('/auth/login', { name, password })
    return data
  },
  
  getProfile: async () => {
    const { data } = await api.get('/auth/me')
    return data
  },
}

// Notes API
export const notesApi = {
  getAll: async () => {
    const { data } = await api.get('/notes')
    return data
  },
  
  getArchived: async () => {
    const { data } = await api.get('/notes/archived')
    return data
  },
  getDeleted: async () => {
    const { data } = await api.get('/notes/deleted')
    return data
  },
  restore: async (id: string) => {
    const { data } = await api.post(`/notes/${id}/restore`)
    return data
  },
  emptyRecycleBin: async () => {
    const { data } = await api.delete('/notes/deleted')
    return data
  },
  
  getOne: async (id: string) => {
    const { data } = await api.get(`/notes/${id}`)
    return data
  },
  
  create: async (note: {
    encryptedContent: string
    encryptedTitle: string
    // New per-field IVs (preferred)
    ivTitle?: string
    ivContent?: string
    // Legacy single iv is still allowed for backcompat
    iv?: string
    color?: string
    scheduledDelete?: string
  }) => {
    const { data } = await api.post('/notes', note)
    return data
  },
  
  update: async (id: string, note: {
    encryptedContent?: string
    encryptedTitle?: string
    ivTitle?: string
    ivContent?: string
    iv?: string
    color?: string
    isPinned?: boolean
    isArchived?: boolean
    scheduledDelete?: string | null
  }) => {
    const { data } = await api.put(`/notes/${id}`, note)
    return data
  },
  
  delete: async (id: string) => {
    const { data } = await api.delete(`/notes/${id}`)
    return data
  },
  permanentlyDelete: async (id: string) => {
    const { data } = await api.delete(`/notes/${id}/permanent`)
    return data
  },
  
  togglePin: async (id: string) => {
    const { data } = await api.patch(`/notes/${id}/pin`)
    return data
  },
  
  toggleArchive: async (id: string) => {
    const { data } = await api.patch(`/notes/${id}/archive`)
    return data
  },
}

// Share API
export const shareApi = {
  createShareLink: async (noteId: string, data: {
    encryptedShareKey: string
    shareKeyVerifier: string
    sharedEncryptedTitle?: string
    sharedEncryptedContent?: string
    // Per-field share IVs preferred
    shareIvTitle?: string
    shareIvContent?: string
    // Legacy field allowed for backcompat
    shareIv?: string
    deleteOnView?: boolean
  }) => {
    const response = await api.post(`/share/notes/${noteId}`, data)
    return response.data
  },
  
  getSharedNote: async (shareId: string) => {
    const { data } = await api.get(`/share/public/${shareId}`)
    return data
  },
  
  verifyShareKey: async (shareId: string, keyVerifier: string) => {
    const { data } = await api.post(`/share/public/${shareId}/verify`, { keyVerifier })
    return data
  },
  
  removeShareLink: async (noteId: string) => {
    const { data } = await api.delete(`/share/notes/${noteId}`)
    return data
  },
  
  getSharedWithMe: async () => {
    const { data } = await api.get('/share/shared-with-me')
    return data
  },
}
