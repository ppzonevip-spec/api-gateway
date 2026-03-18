import axios from 'axios'

const api = axios.create({ baseURL: '/api/v1', withCredentials: true })

let accessToken: string | null = null

export function setAccessToken(token: string | null) { accessToken = token }
export function getAccessToken() { return accessToken }

api.interceptors.request.use(config => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(
  res => res,
  async err => {
    if (err.response?.status === 401 && !err.config._retry) {
      err.config._retry = true
      try {
        const res = await axios.post('/api/v1/auth/refresh', {}, { withCredentials: true })
        accessToken = res.data.access_token
        err.config.headers.Authorization = `Bearer ${accessToken}`
        return api(err.config)
      } catch {
        accessToken = null
        window.location.href = '/login'
      }
    }
    return Promise.reject(err)
  }
)

export default api
