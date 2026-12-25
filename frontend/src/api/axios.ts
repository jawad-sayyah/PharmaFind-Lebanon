import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    if (
      data &&
      typeof data === "object" &&
      typeof data.error === "string" &&
      !data.message
    ) {
      data.message = data.error;
    }
    return Promise.reject(error);
  }
);

export default api;