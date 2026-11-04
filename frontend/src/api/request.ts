import axios from 'axios';
import { message } from 'antd';
import { useAuthStore } from '../store/auth';

const request = axios.create({ baseURL: '/api', timeout: 30000 });

request.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

request.interceptors.response.use(
  (response) => {
    // 文件下载等 blob 响应直接返回
    if (response.config.responseType === 'blob') return response;
    const body = response.data;
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) return body.data;
      message.error(body.message || '请求失败');
      return Promise.reject(new Error(body.message));
    }
    return body;
  },
  (error) => {
    const status = error.response?.status;
    const msg = error.response?.data?.message || '网络错误';
    if (status === 401) {
      useAuthStore.getState().logout();
      if (window.location.pathname !== '/login') window.location.href = '/login';
    } else {
      message.error(msg);
    }
    return Promise.reject(error);
  },
);

export default request;
