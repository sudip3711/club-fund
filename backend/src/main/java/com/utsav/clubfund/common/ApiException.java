package com.utsav.clubfund.common;

import org.springframework.http.HttpStatus;
import org.jspecify.annotations.NonNull;

public class ApiException extends RuntimeException {
    private final @NonNull HttpStatus status;

    public ApiException(@NonNull HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    public @NonNull HttpStatus status() { return status; }

    public static ApiException badRequest(String message) { return new ApiException(HttpStatus.BAD_REQUEST, message); }
    public static ApiException unauthorized(String message) { return new ApiException(HttpStatus.UNAUTHORIZED, message); }
    public static ApiException forbidden(String message) { return new ApiException(HttpStatus.FORBIDDEN, message); }
    public static ApiException notFound(String message) { return new ApiException(HttpStatus.NOT_FOUND, message); }
    public static ApiException conflict(String message) { return new ApiException(HttpStatus.CONFLICT, message); }
    public static ApiException tooManyRequests(String message) { return new ApiException(HttpStatus.TOO_MANY_REQUESTS, message); }
}
