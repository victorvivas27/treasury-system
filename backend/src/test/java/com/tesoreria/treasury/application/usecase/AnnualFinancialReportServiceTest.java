package com.tesoreria.treasury.application.usecase;

import com.tesoreria.treasury.core.model.*;
import com.tesoreria.alumno.application.usecase.AlumnoService;
import com.tesoreria.alumno.core.model.GeneroAlumno;
import com.tesoreria.apoderado.core.port.in.GetApoderadoUseCase;
import com.tesoreria.shared.domain.pagination.PageResponse;
import com.tesoreria.treasury.core.port.in.TreasuryUseCase;
import com.tesoreria.treasury.core.port.out.CollectionRepository;
import com.tesoreria.familia.core.port.in.GetFamiliaUseCase;
import com.tesoreria.familia.core.model.FamilyTreasuryData;
import com.tesoreria.treasury.infrastructure.adapter.out.persistence.entity.SchoolEventEntity;
import com.tesoreria.treasury.infrastructure.adapter.out.persistence.entity.SchoolEventParticipantEmbeddable;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AnnualFinancialReportServiceTest {
    @Test
    void includesCurrentCommunityCountsWithoutTreatingThemAsHistorical() {
        AlumnoService students = mock(AlumnoService.class);
        GetApoderadoUseCase guardians = mock(GetApoderadoUseCase.class);
        when(students.countActiveByGender()).thenReturn(Map.of(GeneroAlumno.MASCULINO, 12L,
                GeneroAlumno.FEMENINO, 13L, GeneroAlumno.OTROS, 1L));
        when(guardians.findAll(any())).thenReturn(new PageResponse<>(List.of(), 0, 1, 30, 30));
        var service = new AnnualFinancialReportService(mock(TreasuryUseCase.class), mock(CollectionRepository.class),
                mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), students, guardians);
        var community = service.generate(2024, LocalDate.of(2024, 3, 31)).community();
        assertEquals(26, community.students());
        assertEquals(12, community.boys());
        assertEquals(13, community.girls());
        assertEquals(1, community.other());
        assertEquals(30, community.guardians());
    }
    @Test
    void excludesCancelledAndAfterCutoffAndReconcilesMonths() {
        TreasuryUseCase treasury = mock(TreasuryUseCase.class);
        TreasuryIncome active = mock(TreasuryIncome.class);
        TreasuryIncome cancelled = mock(TreasuryIncome.class);
        TreasuryExpense expense = mock(TreasuryExpense.class);
        when(active.status()).thenReturn(IncomeStatus.ACTIVE);
        when(active.incomeDate()).thenReturn(LocalDate.of(2024, 1, 10));
        when(active.category()).thenReturn(IncomeCategory.SALE);
        when(active.amount()).thenReturn(new BigDecimal("15000"));
        when(cancelled.status()).thenReturn(IncomeStatus.CANCELLED);
        when(expense.status()).thenReturn(ExpenseStatus.ACTIVE);
        when(expense.expenseDate()).thenReturn(LocalDate.of(2024, 2, 1));
        when(expense.category()).thenReturn(ExpenseCategory.FOOD);
        when(expense.amount()).thenReturn(new BigDecimal("100000"));
        when(treasury.listIncomes(2024)).thenReturn(List.of(active, cancelled));
        when(treasury.listExpenses(2024)).thenReturn(List.of(expense));
        when(treasury.listConfigs()).thenReturn(List.of());
        var service = new AnnualFinancialReportService(treasury, mock(CollectionRepository.class), mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS));
        var january = service.generate(2024, LocalDate.of(2024, 1, 31));
        assertEquals(new BigDecimal("15000"), january.income());
        assertEquals(BigDecimal.ZERO, january.expense());
        assertEquals(1, january.movementCount());
        var february = service.generate(2024, LocalDate.of(2024, 2, 29));
        assertEquals(new BigDecimal("-85000"), february.net());
        assertEquals(new BigDecimal("100000"), february.months().get(1).expense());
        assertEquals(new BigDecimal("15000"), february.incomeCategories().get(0).amount());
        assertEquals(new BigDecimal("100000"), february.expenseCategories().get(0).amount());
        verify(treasury, never()).listActivePayments(anyInt());
    }

    @Test
    void rejectsCutoffOutsideYear() {
        var service = new AnnualFinancialReportService(mock(TreasuryUseCase.class), mock(CollectionRepository.class), mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS));
        assertThrows(IllegalArgumentException.class, () -> service.generate(2024, LocalDate.of(2025, 1, 1)));
    }

    @Test
    void includesOnlyValidPaymentsAndReconcilesCategoriesAndMonths() {
        TreasuryUseCase treasury = mock(TreasuryUseCase.class);
        AnnualFeeConfig config = mock(AnnualFeeConfig.class);
        FeePayment valid = mock(FeePayment.class);
        FeePayment annulled = mock(FeePayment.class);
        when(config.year()).thenReturn(2024);
        when(treasury.listConfigs()).thenReturn(List.of(config));
        when(valid.paymentDate()).thenReturn(LocalDate.of(2024, 3, 1));
        when(valid.amount()).thenReturn(new BigDecimal("50000"));
        when(annulled.annulled()).thenReturn(true);
        when(treasury.listActivePayments(2024)).thenReturn(List.of(valid, annulled));
        when(treasury.listActivePaymentsBetween(LocalDate.of(2024, 1, 1), LocalDate.of(2024, 4, 1)))
                .thenReturn(List.of(valid, annulled));
        var result = new AnnualFinancialReportService(treasury, mock(CollectionRepository.class), mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS)).generate(2024, LocalDate.of(2024, 3, 31));
        assertEquals(new BigDecimal("50000"), result.income());
        assertEquals(result.income(), result.incomeCategories().stream().map(AnnualFinancialReportService.Category::amount)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        assertEquals(result.income(), result.months().stream().map(AnnualFinancialReportService.Month::income)
                .reduce(BigDecimal.ZERO, BigDecimal::add));
        assertEquals(1, result.movementCount());
    }

    @Test
    void includesPaymentsInTheCashYearEvenWithoutThatYearsFeePlan() {
        TreasuryUseCase treasury = mock(TreasuryUseCase.class);
        FeePayment previousPlanPayment = mock(FeePayment.class);
        when(previousPlanPayment.paymentDate()).thenReturn(LocalDate.of(2024, 1, 2));
        when(previousPlanPayment.amount()).thenReturn(new BigDecimal("12000"));
        when(treasury.listActivePaymentsBetween(LocalDate.of(2024, 1, 1), LocalDate.of(2024, 2, 1)))
                .thenReturn(List.of(previousPlanPayment));
        var report = new AnnualFinancialReportService(treasury, mock(CollectionRepository.class),
                mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS)).generate(2024, LocalDate.of(2024, 1, 31));
        assertEquals(new BigDecimal("12000"), report.income());
        assertFalse(report.fees().configured());
        verify(treasury, never()).listActivePayments(2024);
    }

    @Test
    void collectionPaymentsAreNotCountedTwiceAndUnpostedAreSeparate() {
        TreasuryUseCase treasury = mock(TreasuryUseCase.class);
        CollectionRepository collections = mock(CollectionRepository.class);
        CollectionCampaign campaign = mock(CollectionCampaign.class);
        CollectionCampaign.Movement familyPayment = mock(CollectionCampaign.Movement.class);
        TreasuryIncome posted = mock(TreasuryIncome.class);
        when(campaign.title()).thenReturn("Actividad");
        when(campaign.incomeId()).thenReturn(7L);
        when(campaign.movements()).thenReturn(List.of(familyPayment));
        when(familyPayment.familyId()).thenReturn(1L);
        when(familyPayment.date()).thenReturn(LocalDate.of(2024, 2, 1));
        when(familyPayment.amount()).thenReturn(new BigDecimal("10000"));
        when(collections.list(2024)).thenReturn(List.of(campaign));
        when(posted.id()).thenReturn(7L);
        when(posted.status()).thenReturn(IncomeStatus.ACTIVE);
        when(posted.incomeDate()).thenReturn(LocalDate.of(2024, 3, 1));
        when(posted.category()).thenReturn(IncomeCategory.SCHOOL_ACTIVITY);
        when(posted.amount()).thenReturn(new BigDecimal("10000"));
        when(treasury.listIncomes(2024)).thenReturn(List.of(posted));
        var service = new AnnualFinancialReportService(treasury, collections, mock(SchoolEventService.class), mock(GetFamiliaUseCase.class), mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS));
        var beforePosting = service.generate(2024, LocalDate.of(2024, 2, 29));
        assertEquals(BigDecimal.ZERO, beforePosting.income());
        assertEquals(new BigDecimal("10000"), beforePosting.activities().get(0).unposted());
        var afterPosting = service.generate(2024, LocalDate.of(2024, 3, 31));
        assertEquals(new BigDecimal("10000"), afterPosting.income());
        assertEquals(new BigDecimal("10000"), afterPosting.activities().get(0).income());
        assertEquals(BigDecimal.ZERO, afterPosting.activities().get(0).unposted());
    }

    @Test
    void separatesCepaAndIdentifiesCourseTripAndLinkedEventIncome() {
        TreasuryUseCase treasury = mock(TreasuryUseCase.class);
        SchoolEventService events = mock(SchoolEventService.class);
        GetFamiliaUseCase families = mock(GetFamiliaUseCase.class);
        SchoolEventEntity event = mock(SchoolEventEntity.class);
        SchoolEventParticipantEmbeddable participant = mock(SchoolEventParticipantEmbeddable.class);
        TreasuryIncome income = mock(TreasuryIncome.class);
        TreasuryExpense trip = mock(TreasuryExpense.class);
        FamilyContribution cepa = mock(FamilyContribution.class);
        FamilyContribution solidarity = mock(FamilyContribution.class);
        FamilyContribution cancelled = mock(FamilyContribution.class);
        when(event.getName()).thenReturn("Fiesta familiar");
        when(event.getEventDate()).thenReturn(LocalDate.of(2024, 2, 1));
        when(event.getParticipants()).thenReturn(List.of(participant));
        when(participant.getTransferIncomeId()).thenReturn(7L);
        when(events.list(2024)).thenReturn(List.of(event));
        when(income.id()).thenReturn(7L);
        when(income.status()).thenReturn(IncomeStatus.ACTIVE);
        when(income.incomeDate()).thenReturn(LocalDate.of(2024, 2, 3));
        when(income.category()).thenReturn(IncomeCategory.EVENT);
        when(income.amount()).thenReturn(new BigDecimal("20000"));
        when(treasury.listIncomes(2024)).thenReturn(List.of(income));
        when(trip.status()).thenReturn(ExpenseStatus.ACTIVE);
        when(trip.expenseDate()).thenReturn(LocalDate.of(2024, 2, 4));
        when(trip.description()).thenReturn("Bus Paseo de fin de año");
        when(trip.category()).thenReturn(ExpenseCategory.TRANSPORT);
        when(trip.amount()).thenReturn(new BigDecimal("9000"));
        when(treasury.listExpenses(2024)).thenReturn(List.of(trip));
        when(families.obtenerDatosTesoreria()).thenReturn(List.of(new FamilyTreasuryData(1L, "F1", 1L, "Estudiante A", "", "Apoderado A"),
                new FamilyTreasuryData(2L, "F2", 2L, "Estudiante B", "", "Apoderado B")));
        when(cepa.type()).thenReturn(ContributionType.CEPA);
        when(cepa.status()).thenReturn(ContributionStatus.PAID);
        when(cepa.familyId()).thenReturn(1L);
        when(cepa.paymentDate()).thenReturn(LocalDate.of(2024, 2, 2));
        when(cepa.amount()).thenReturn(new BigDecimal("5000"));
        when(solidarity.type()).thenReturn(ContributionType.SOLIDARIA);
        when(solidarity.status()).thenReturn(ContributionStatus.PAID);
        when(solidarity.familyId()).thenReturn(2L);
        when(solidarity.paymentDate()).thenReturn(LocalDate.of(2024, 2, 5));
        when(cancelled.type()).thenReturn(ContributionType.SOLIDARIA);
        when(cancelled.status()).thenReturn(ContributionStatus.CANCELLED);
        when(treasury.listContributions(2024)).thenReturn(List.of(cepa, solidarity, cancelled));
        var report = new AnnualFinancialReportService(treasury, mock(CollectionRepository.class), events, families, mock(AlumnoService.class), mock(GetApoderadoUseCase.class, RETURNS_DEEP_STUBS))
                .generate(2024, LocalDate.of(2024, 3, 31));
        assertEquals(new BigDecimal("20000"), report.income());
        assertEquals(new BigDecimal("20000"), report.eventIncomes().get(0).income());
        assertEquals(new BigDecimal("9000"), report.courseTripTotal());
        assertEquals("Bus Paseo de fin de año", report.movements().get(1).description());
        assertEquals(1, report.cepa().paid());
        assertEquals(1, report.cepa().notRecordedAsPaid());
        assertEquals(new BigDecimal("5000"), report.cepaDetail().recordedTotal());
        assertEquals("Apoderado A", report.cepaDetail().payments().get(0).guardian());
        assertEquals(1, report.solidarity().paidCount());
        assertEquals(1, report.solidarity().withoutAmount());
        assertEquals("Apoderado B", report.solidarity().payments().get(0).guardian());
    }
}
