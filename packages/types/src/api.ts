export type ApiSuccess<T> = {
  data: T
  error: null
}

export type ApiError = {
  data: null
  error: {
    code: string
    message: string
  }
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError

export type PaginationParams = {
  page: number
  pageSize: number
}
