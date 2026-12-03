package treasury;

import com.tesoreria.TesoreriaAppApplication;
import com.tesoreria.organization.infrastructure.persistence.OrganizationEntity;
import com.tesoreria.organization.infrastructure.persistence.OrganizationJpaRepository;
import com.tesoreria.organization.config.TenantUserDetails;
import com.tesoreria.treasury.infrastructure.adapter.out.persistence.entity.FeePaymentEntity;
import com.tesoreria.treasury.infrastructure.adapter.out.persistence.repository.FeePaymentJpaRepository;
import com.tesoreria.user.config.security.JwtService;
import com.tesoreria.user.core.constant.RoleEnum;
import com.tesoreria.user.infrastructure.adapter.out.persistence.entity.UserEntity;
import com.tesoreria.user.infrastructure.adapter.out.persistence.repository.UserJpaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@org.junit.jupiter.api.Tag("integration")
@SpringBootTest(classes = TesoreriaAppApplication.class, properties = {
        "spring.config.import=", "spring.flyway.enabled=false",
        "spring.datasource.url=jdbc:h2:mem:annual-report-security;DB_CLOSE_DELAY=-1",
        "app.web-push.enabled=false", "app.storage.gcs.enabled=false",
        "MERCADO_PAGO_ACCESS_TOKEN=", "MERCADO_PAGO_WEBHOOK_SECRET=",
        "MERCADO_PAGO_ORGANIZATION_ID=0", "MERCADO_PAGO_COLLECTOR_ID=",
        "MERCADO_PAGO_RETURN_URL=", "MERCADO_PAGO_WEBHOOK_URL="
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AnnualFinancialReportSecurityIntegrationTest {
    private static final String REPORT = "/api/v1/tesoreria/informe-financiero-anual";
    @Autowired MockMvc http;
    @Autowired OrganizationJpaRepository organizations;
    @Autowired UserJpaRepository users;
    @Autowired JwtService jwt;
    @Autowired UserDetailsService details;
    @Autowired FeePaymentJpaRepository payments;

    @Test void onlyAdminsCanReadAndOrganizationsRemainIsolated() throws Exception {
        Long first = organization();
        Long second = organization();
        String adminA = token(first, RoleEnum.ADMIN);
        String adminB = token(second, RoleEnum.ADMIN);
        String guardian = token(first, RoleEnum.USER);
        createIncome(adminA, 12500);
        createIncome(adminB, 34000);
        recordPayment(first, LocalDate.of(2024, 2, 4), "12000");
        recordPayment(second, LocalDate.of(2024, 2, 4), "9000");
        recordPayment(first, LocalDate.of(2025, 1, 1), "4000");
        http.perform(get(REPORT).param("year", "2024")).andExpect(status().isUnauthorized());
        http.perform(get(REPORT).param("year", "2024").header("Authorization", guardian))
                .andExpect(status().isForbidden());
        http.perform(get(REPORT).param("year", "2024").header("Authorization", adminA))
                .andExpect(status().isOk()).andExpect(jsonPath("$.income").value(24500));
        http.perform(get(REPORT).param("year", "2024").header("Authorization", adminB))
                .andExpect(status().isOk()).andExpect(jsonPath("$.income").value(43000));
    }

    private void recordPayment(Long organization, LocalDate date, String amount) {
        var principal = new TenantUserDetails(1L, organization, "report-test@example.com", "secret", RoleEnum.ADMIN, true, true);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        try {
            FeePaymentEntity payment = new FeePaymentEntity();
            payment.setObligationId(1L); payment.setPaymentDate(date); payment.setAmount(new BigDecimal(amount));
            payment.setRegisteredBy("report-test"); payment.setCreatedAt(LocalDateTime.now());
            payments.saveAndFlush(payment);
        } finally { SecurityContextHolder.clearContext(); }
    }

    private void createIncome(String authorization, int amount) throws Exception {
        http.perform(post("/api/v1/tesoreria/ingresos").header("Authorization", authorization)
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"schoolYear":2024,"description":"Ingreso de prueba","amount":%d,
                     "incomeDate":"2024-02-01","category":"SALE"}
                    """.formatted(amount))).andExpect(status().isCreated());
    }

    private Long organization() {
        OrganizationEntity value = new OrganizationEntity();
        value.setName("Curso de prueba"); value.setSlug("report-" + UUID.randomUUID());
        value.setSchoolYear(2026); value.setCourseName("1 Básico A");
        return organizations.saveAndFlush(value).getId();
    }

    private String token(Long organization, RoleEnum role) {
        String id = UUID.randomUUID().toString();
        UserEntity value = new UserEntity();
        value.setCode("RF-" + id.substring(0, 12)); value.setNombre("Prueba");
        value.setCorreo(id + "@test.local"); value.setPassword("Test123!"); value.setRol(role);
        value.setOrganizationId(organization); value.setEmailVerifiedAt(LocalDateTime.now());
        users.saveAndFlush(value);
        return "Bearer " + jwt.generateToken(details.loadUserByUsername(value.getCorreo()));
    }
}
