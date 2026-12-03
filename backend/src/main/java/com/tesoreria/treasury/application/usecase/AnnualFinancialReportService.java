package com.tesoreria.treasury.application.usecase;

import com.tesoreria.treasury.core.model.*;
import com.tesoreria.treasury.core.port.in.TreasuryUseCase;
import com.tesoreria.treasury.core.port.out.CollectionRepository;
import com.tesoreria.familia.core.port.in.GetFamiliaUseCase;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Cash movements recorded in treasury; collection entries are already posted to the ledger. */
@Service
public class AnnualFinancialReportService {
    private final TreasuryUseCase treasury;
    private final CollectionRepository collections;
    private final SchoolEventService events;
    private final GetFamiliaUseCase families;

    public AnnualFinancialReportService(TreasuryUseCase treasury, CollectionRepository collections,
                                        SchoolEventService events, GetFamiliaUseCase families) {
        this.treasury = treasury;
        this.collections = collections;
        this.events = events;
        this.families = families;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Report generate(int year, LocalDate requestedCutoff) {
        LocalDate today = LocalDate.now(ZoneId.of("America/Santiago"));
        if (year < 2000 || year > today.getYear()) throw new IllegalArgumentException("Año inválido");
        LocalDate end = LocalDate.of(year, 12, 31);
        LocalDate cutoff = requestedCutoff == null ? (end.isAfter(today) ? today : end) : requestedCutoff;
        if (cutoff.getYear() != year || cutoff.isAfter(today)) throw new IllegalArgumentException("Fecha de corte inválida");
        List<Movement> movements = new ArrayList<>();
        List<TreasuryIncome> incomes = treasury.listIncomes(year);
        List<TreasuryExpense> expenses = treasury.listExpenses(year);
        incomes.stream().filter(i -> i.status() == IncomeStatus.ACTIVE)
                .filter(i -> inPeriod(i.incomeDate(), year, cutoff))
                .forEach(i -> movements.add(new Movement(i.incomeDate(), "Ingreso", i.category() == null ? "Sin clasificar" : i.category().name(), i.amount(), BigDecimal.ZERO)));
        expenses.stream().filter(e -> e.status() == ExpenseStatus.ACTIVE)
                .filter(e -> inPeriod(e.expenseDate(), year, cutoff))
                .forEach(e -> movements.add(new Movement(e.expenseDate(), "Egreso", e.category() == null ? "Sin clasificar" : e.category().name(), BigDecimal.ZERO, e.amount())));
        boolean hasFees = treasury.listConfigs().stream().anyMatch(c -> c.year() == year);
        List<FeeObligation> obligations = hasFees ? treasury.listObligations(year) : List.of();
        List<FeePayment> planPayments = hasFees ? treasury.listActivePayments(year).stream().filter(p -> !p.annulled())
                .filter(p -> p.paymentDate() != null && !p.paymentDate().isAfter(cutoff)).toList() : List.of();
        List<FeePayment> payments = treasury.listActivePaymentsBetween(LocalDate.of(year, 1, 1), cutoff.plusDays(1))
                .stream().filter(p -> !p.annulled()).filter(p -> inPeriod(p.paymentDate(), year, cutoff)).toList();
        payments.forEach(p -> movements.add(new Movement(p.paymentDate(), "Cuota", "Cuotas", p.amount(), BigDecimal.ZERO)));
        movements.sort(java.util.Comparator.comparing(Movement::date));
        BigDecimal income = movements.stream().map(Movement::income).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal expense = movements.stream().map(Movement::expense).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<Month> months = new ArrayList<>();
        for (int month = 1; month <= cutoff.getMonthValue(); month++) {
            int current = month;
            BigDecimal received = movements.stream().filter(m -> m.date().getMonthValue() == current)
                    .map(Movement::income).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal spent = movements.stream().filter(m -> m.date().getMonthValue() == current)
                    .map(Movement::expense).reduce(BigDecimal.ZERO, BigDecimal::add);
            months.add(new Month(month, received, spent));
        }
        List<Activity> activities = activities(collections.list(year), incomes, expenses, year, cutoff);
        BigDecimal feesExpected = obligations.stream().map(FeeObligation::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<FeePayment> currentPlanPayments = planPayments.stream().filter(p -> inPeriod(p.paymentDate(), year, cutoff)).toList();
        BigDecimal feesReceived = currentPlanPayments.stream().map(FeePayment::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal paidAgainstPlan = planPayments.stream().map(FeePayment::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        FeeSummary fees = new FeeSummary(hasFees, feesExpected, feesReceived, feesExpected.subtract(paidAgainstPlan), currentPlanPayments.size());
        List<EventIncome> eventIncomes = events.list(year).stream().filter(e -> inPeriod(e.getEventDate(), year, cutoff))
                .map(event -> {
                    var ids = event.getParticipants().stream().map(p -> p.getTransferIncomeId())
                            .filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
                    BigDecimal amount = incomes.stream().filter(i -> ids.contains(i.id()) && i.status() == IncomeStatus.ACTIVE
                                    && inPeriod(i.incomeDate(), year, cutoff))
                            .map(TreasuryIncome::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
                    return new EventIncome(event.getName(), event.getEventDate(), amount);
                }).toList();
        List<ExpenseDetail> trip = expenses.stream().filter(e -> e.status() == ExpenseStatus.ACTIVE
                        && inPeriod(e.expenseDate(), year, cutoff) && isCourseTrip(e.description()))
                .map(e -> new ExpenseDetail(e.expenseDate(), e.description(), e.amount())).toList();
        BigDecimal tripTotal = trip.stream().map(ExpenseDetail::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        var activeFamilies = families.obtenerDatosTesoreria().stream().map(f -> f.familyId())
                .collect(java.util.stream.Collectors.toSet());
        long cepaPaid = treasury.listContributions(year).stream().filter(c -> c.type() == ContributionType.CEPA
                        && c.status() == ContributionStatus.PAID && activeFamilies.contains(c.familyId())
                        && inPeriod(c.paymentDate(), year, cutoff)).map(FamilyContribution::familyId).distinct().count();
        CepaSummary cepa = new CepaSummary(activeFamilies.size(), cepaPaid, activeFamilies.size() - cepaPaid);
        return new Report(year, cutoff, today, income, expense, income.subtract(expense), movements.size(), months,
                categories(movements, true), categories(movements, false), activities, fees, eventIncomes, trip, tripTotal, cepa, movements);
    }

    private boolean isCourseTrip(String description) {
        return description != null && java.util.regex.Pattern.compile("\\bpaseo\\s+(?:del\\s+)?curso\\b",
                java.util.regex.Pattern.CASE_INSENSITIVE | java.util.regex.Pattern.UNICODE_CASE).matcher(description).find();
    }

    private List<Activity> activities(List<CollectionCampaign> campaigns, List<TreasuryIncome> incomes,
                                      List<TreasuryExpense> expenses, int year, LocalDate cutoff) {
        return campaigns.stream().map(campaign -> {
            var incomeIds = campaign.movements().stream().map(CollectionCampaign.Movement::incomeId)
                    .filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
            if (campaign.incomeId() != null) incomeIds.add(campaign.incomeId());
            var expenseIds = campaign.movements().stream().map(CollectionCampaign.Movement::expenseId)
                    .filter(java.util.Objects::nonNull).collect(java.util.stream.Collectors.toSet());
            BigDecimal income = incomes.stream().filter(i -> incomeIds.contains(i.id()) && i.status() == IncomeStatus.ACTIVE
                            && inPeriod(i.incomeDate(), year, cutoff))
                    .map(TreasuryIncome::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            BigDecimal expense = expenses.stream().filter(e -> expenseIds.contains(e.id()) && e.status() == ExpenseStatus.ACTIVE
                            && inPeriod(e.expenseDate(), year, cutoff))
                    .map(TreasuryExpense::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            boolean postedByCutoff = incomes.stream().anyMatch(i -> incomeIds.contains(i.id())
                    && i.status() == IncomeStatus.ACTIVE && inPeriod(i.incomeDate(), year, cutoff));
            BigDecimal unposted = !postedByCutoff ? campaign.movements().stream()
                    .filter(m -> m.familyId() != null && !m.cancelled() && inPeriod(m.date(), year, cutoff))
                    .map(CollectionCampaign.Movement::amount).reduce(BigDecimal.ZERO, BigDecimal::add) : BigDecimal.ZERO;
            return new Activity(campaign.title(), income, expense, income.subtract(expense), unposted);
        }).toList();
    }

    private List<Category> categories(List<Movement> movements, boolean incoming) {
        Map<String, List<Movement>> groups = new TreeMap<>();
        movements.stream().filter(m -> (incoming ? m.income() : m.expense()).signum() != 0)
                .forEach(m -> groups.computeIfAbsent(m.category(), ignored -> new ArrayList<>()).add(m));
        return groups.entrySet().stream().map(entry -> new Category(entry.getKey(),
                        entry.getValue().stream().map(m -> incoming ? m.income() : m.expense())
                                .reduce(BigDecimal.ZERO, BigDecimal::add), entry.getValue().size()))
                .sorted(java.util.Comparator.comparing(Category::amount).reversed().thenComparing(Category::name))
                .toList();
    }

    private boolean inPeriod(LocalDate date, int year, LocalDate cutoff) {
        return date != null && date.getYear() == year && !date.isAfter(cutoff);
    }

    public record Movement(LocalDate date, String type, String category, BigDecimal income, BigDecimal expense) { }
    public record Month(int month, BigDecimal income, BigDecimal expense) { }
    public record Category(String name, BigDecimal amount, int count) { }
    public record Activity(String name, BigDecimal income, BigDecimal expense, BigDecimal net, BigDecimal unposted) { }
    public record FeeSummary(boolean configured, BigDecimal expected, BigDecimal received, BigDecimal pending, int paymentCount) { }
    public record EventIncome(String name, LocalDate date, BigDecimal income) { }
    public record ExpenseDetail(LocalDate date, String description, BigDecimal amount) { }
    public record CepaSummary(int currentFamilies, long paid, long notRecordedAsPaid) { }
    public record Report(int year, LocalDate cutoff, LocalDate generatedOn, BigDecimal income, BigDecimal expense,
                         BigDecimal net, int movementCount, List<Month> months, List<Category> incomeCategories,
                         List<Category> expenseCategories, List<Activity> activities, FeeSummary fees,
                         List<EventIncome> eventIncomes, List<ExpenseDetail> courseTripExpenses,
                         BigDecimal courseTripTotal, CepaSummary cepa, List<Movement> movements) { }
}
