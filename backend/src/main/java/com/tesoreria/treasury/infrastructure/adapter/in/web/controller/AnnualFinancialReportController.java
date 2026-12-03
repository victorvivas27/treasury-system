package com.tesoreria.treasury.infrastructure.adapter.in.web.controller;

import com.tesoreria.treasury.application.usecase.AnnualFinancialReportService;
import com.tesoreria.shared.infrastructure.constant.ApiConstants;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;

@RestController
@RequestMapping(ApiConstants.TREASURY)
public class AnnualFinancialReportController {
    private final AnnualFinancialReportService service;

    public AnnualFinancialReportController(AnnualFinancialReportService service) { this.service = service; }

    @GetMapping("/informe-financiero-anual")
    @PreAuthorize("hasRole('ADMIN')")
    public AnnualFinancialReportService.Report generate(@RequestParam int year,
            @RequestParam(required = false) LocalDate cutoff) {
        try { return service.generate(year, cutoff); }
        catch (IllegalArgumentException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage(), ex); }
    }
}
