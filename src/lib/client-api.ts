export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details: Record<string, unknown> = {}
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", "Không có kết nối mạng hoặc máy chủ tạm gián đoạn");
  }

  if (res.status === 401) {
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.replace("/login");
    }
    throw new ApiClientError(401, "UNAUTHORIZED", "Phiên đăng nhập đã hết hạn");
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const errObj = data?.error;
    throw new ApiClientError(
      res.status,
      errObj?.code ?? "REQUEST_FAILED",
      errObj?.message ?? "Yêu cầu thất bại",
      errObj?.details ?? {}
    );
  }

  return data as T;
}
