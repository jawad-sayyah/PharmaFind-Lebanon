const baseURL = import.meta.env.VITE_API_URL || "/api";

type RequestConfig = RequestInit & {
  headers?: HeadersInit;
  params?: Record<string, unknown>;
};

const api = {
  interceptors: {
    request: {
      use: (
        fulfilled: (config: RequestConfig) => RequestConfig | Promise<RequestConfig>
      ) => fulfilled,
    },
    response: {
      use: (
        fulfilled: (response: unknown) => unknown,
        rejected?: (error: unknown) => unknown
      ) => ({ fulfilled, rejected }),
    },
  },

  async request(url: string, config: RequestConfig = {}): Promise<unknown> {
    const token = localStorage.getItem("token");
    const headers = new Headers(config.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let requestUrl = url.startsWith("http") ? url : `${baseURL}${url}`;
    if (config.params) {
      const query = new URLSearchParams();
      Object.entries(config.params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) query.set(key, String(value));
      });
      const separator = requestUrl.includes("?") ? "&" : "?";
      requestUrl += `${separator}${query.toString()}`;
    }

    const response = await fetch(requestUrl, { ...config, headers });
    let data: unknown = null;
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await response.json().catch(() => null);
    } else {
      data = await response.text().catch(() => null);
    }

    const result = {
      data,
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
      config,
    };

    if (!response.ok) {
      const dataRecord = data as Record<string, unknown> | null;
      if (
        dataRecord &&
        typeof dataRecord.error === "string" &&
        !dataRecord.message
      ) {
        dataRecord.message = dataRecord.error;
      }
      const error = Object.assign(new Error(response.statusText || "Request failed"), {
        response: result,
      });
      throw error;
    }

    return result;
  },

  get(url: string, config?: RequestConfig) {
    return api.request(url, { ...config, method: "GET" });
  },
  post(url: string, data?: unknown, config?: RequestConfig) {
    return api.request(url, {
      ...config,
      method: "POST",
      body: data instanceof FormData ? data : JSON.stringify(data),
      headers:
        data instanceof FormData
          ? config?.headers
          : { "Content-Type": "application/json", ...config?.headers },
    });
  },
  put(url: string, data?: unknown, config?: RequestConfig) {
    return api.request(url, {
      ...config,
      method: "PUT",
      body: data instanceof FormData ? data : JSON.stringify(data),
      headers:
        data instanceof FormData
          ? config?.headers
          : { "Content-Type": "application/json", ...config?.headers },
    });
  },
  patch(url: string, data?: unknown, config?: RequestConfig) {
    return api.request(url, {
      ...config,
      method: "PATCH",
      body: data instanceof FormData ? data : JSON.stringify(data),
      headers:
        data instanceof FormData
          ? config?.headers
          : { "Content-Type": "application/json", ...config?.headers },
    });
  },
  delete(url: string, config?: RequestConfig) {
    return api.request(url, { ...config, method: "DELETE" });
  },
};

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