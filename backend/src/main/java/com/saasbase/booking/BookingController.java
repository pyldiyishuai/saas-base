package com.saasbase.booking;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.saasbase.booking.BookingService.CreateBookingRequest;
import com.saasbase.tenancy.AuthContext;
import com.saasbase.tenancy.TenantContext;
import jakarta.servlet.http.HttpServletRequest;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @GetMapping
    public List<BookingRow> list(HttpServletRequest request) {
        return bookingService.list(TenantContext.require(request));
    }

    @PostMapping
    public ResponseEntity<BookingRow> create(HttpServletRequest request, @RequestBody CreateBookingRequest body) {
        BookingRow created = bookingService.create(TenantContext.require(request), AuthContext.current(), body);
        return ResponseEntity.status(201).body(created);
    }

    @GetMapping("/{id}")
    public BookingRow get(HttpServletRequest request, @PathVariable long id) {
        return bookingService.get(TenantContext.require(request), id);
    }
}
