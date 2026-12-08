package ru.abondin.hreasy.platform.service.vacation;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import ru.abondin.hreasy.platform.BusinessError;
import ru.abondin.hreasy.platform.BusinessErrorFactory;
import ru.abondin.hreasy.platform.auth.AuthContext;
import ru.abondin.hreasy.platform.repo.vacation.*;
import ru.abondin.hreasy.platform.service.DateTimeService;
import ru.abondin.hreasy.platform.service.mapper.VacationDtoMapper;
import ru.abondin.hreasy.platform.service.vacation.dto.*;

import java.util.Arrays;
import java.util.List;

/**
 * Service to deal with employees vacations
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class VacationService {


    @Data
    @AllArgsConstructor
    public static class VacationFilter {
        private final List<Integer> selectedYears;
    }

    private final DateTimeService dateTimeService;
    private final VacationSecurityValidator validator;
    private final VacationRepo vacationRepo;
    private final VacationHistoryRepo historyRepo;
    private final VacationDtoMapper mapper;
    private final VacPlanningPeriodRepo planningPeriodRepo;

    public Flux<VacationDto> findAll(AuthContext auth, VacationFilter filter) {
        return validator.validateCanViewOvertimes(auth).flatMapMany(v -> vacationRepo.findAll(
                yearsOrDefault(filter.getSelectedYears()), dateTimeService.now()
        ).map(e -> mapper.vacationToDto(e)));
    }

    public Flux<EmployeeVacationShort> currentOrFutureVacations(int employeeId) {
        var now = dateTimeService.now();
        var today = now.toLocalDate();
        return vacationRepo.findFuture(employeeId, now)
                .filter(e -> VacationDto.VacationStatus.isActive(e.getStatus()))
                .map(e -> {
                    var dto = mapper.toEmployeeVacationShortDto(e);
                    dto.setCurrent(
                            // Check if start date is today or early
                            (dto.getStartDate() == null || !e.getStartDate().isAfter(today))
                                    && // Check if endDate date is today or later
                                    (dto.getEndDate() == null || !e.getEndDate().isBefore(today))
                    );
                    return dto;
                });
    }

    public Flux<MyVacationDto> my(AuthContext auth) {
        var now = dateTimeService.now();
        return vacationRepo.findFuture(auth.getEmployeeInfo().getEmployeeId(), now).map(mapper::toMyDto);
    }

    @Transactional
    public Mono<Integer> create(AuthContext auth, int employeeId, VacationCreateOrUpdateDto body) {
        log.info("Create new overtime item: auth={},empl={},body={}", auth.getUsername(), employeeId, body);
        var now = dateTimeService.now();
        return validator.validateCanEditVacations(auth).flatMap(v -> {
            var entry = mapper.toEntry(body);
            entry.setCreatedAt(now);
            entry.setCreatedBy(auth.getEmployeeInfo().getEmployeeId());
            entry.setUpdatedAt(entry.getCreatedAt());
            entry.setUpdatedBy(entry.getCreatedBy());
            entry.setEmployee(employeeId);
            return vacationRepo.save(entry).flatMap(vacation -> {
                var history = mapper.history(vacation);
                history.setCreatedAt(now);
                history.setCreatedBy(auth.getEmployeeInfo().getEmployeeId());
                return historyRepo.save(history).map(VacationEntry.VacationHistoryEntry::getVacationId);
            });
        });
    }

    @Transactional
    public Mono<Integer> requestVacation(AuthContext auth, VacationRequestDto request) {
        log.info("Request vacation {} by {}", request, auth.getUsername());
        var now = dateTimeService.now();
        var today = now.toLocalDate();
        return validateOpenedPlanningPeriod(request.getYear())
                .flatMap(v -> {
                    var entry = mapper.toEntry(request, auth.getEmployeeInfo().getEmployeeId(), now);
                    if (entry.getStartDate() == null){
                        return Mono.error(new BusinessError("errors.vacation.request.validation.start_date_null"));
                    }
                    if (entry.getEndDate() == null){
                        return Mono.error(new BusinessError("errors.vacation.request.validation.end_date_null"));
                    }
                    if (entry.getStartDate().isBefore(today)) {
                        return Mono.error(new BusinessError("errors.vacation.request.validation.start_date_in_past"));
                    }
                    if (entry.getEndDate().isBefore(today)) {
                        return Mono.error(new BusinessError("errors.vacation.request.validation.end_date_in_past"));
                    }
                    if (entry.getStartDate().getYear() != request.getYear()
                            || entry.getEndDate().getYear() != request.getYear()) {
                        return Mono.error(new BusinessError("errors.vacation.request.validation.outside_planning_year"));
                    }
                    return vacationRepo.save(entry).flatMap(vacation -> {
                        var history = mapper.history(vacation);
                        history.setCreatedAt(now);
                        history.setCreatedBy(auth.getEmployeeInfo().getEmployeeId());
                        return historyRepo.save(history).map(VacationEntry.VacationHistoryEntry::getVacationId);
                    });
                });
    }

    public Mono<Integer> rejectRequestedVacation(AuthContext auth, int vacationId) {
        log.info("Reject requested vacation {} by {}", vacationId, auth.getUsername());
        return vacationRepo.findById(vacationId)
                .switchIfEmpty(Mono.error(new BusinessError("errors.entity.not.found", Integer.toString(vacationId))))
                .flatMap(v -> validateOpenedPlanningPeriod(v.getYear()).map(r -> v))
                .flatMap(entry -> {
                    if (!entry.getEmployee().equals(auth.getEmployeeInfo().getEmployeeId())) {
                        return Mono.error(new BusinessError("errors.vacation.not.your", Integer.toString(vacationId)));
                    }
                    if (VacationDto.VacationStatus.REQUESTED.getStatusId() != entry.getStatus()) {
                        return Mono.error(new BusinessError("errors.vacation.status.not.requested", Integer.toString(vacationId)));
                    }
                    entry.setStatus(VacationDto.VacationStatus.REJECTED.getStatusId());
                    entry.setUpdatedAt(dateTimeService.now());
                    entry.setUpdatedBy(auth.getEmployeeInfo().getEmployeeId());
                    return vacationRepo.save(entry).flatMap(vacation -> {
                        var history = mapper.history(vacation);
                        history.setCreatedAt(dateTimeService.now());
                        history.setCreatedBy(auth.getEmployeeInfo().getEmployeeId());
                        return historyRepo.save(history).map(VacationEntry.VacationHistoryEntry::getVacationId);
                    });
                });
    }

    @Transactional
    public Mono<Integer> update(AuthContext auth, int employeeId, int vacationId, VacationCreateOrUpdateDto body) {
        log.info("Update overtime item: auth={},empl={},vacationId={}, body={}", auth.getUsername(), employeeId, vacationId, body);
        var now = dateTimeService.now();
        return validator.validateCanEditVacations(auth)
                .flatMap(v -> vacationRepo.findById(vacationId))
                .switchIfEmpty(Mono.error(new BusinessError("errors.entity.not.found", Integer.toString(vacationId))))
                .flatMap(entry -> {
                    mapper.copyToEntry(body, entry);
                    entry.setId(vacationId);
                    entry.setUpdatedAt(now);
                    entry.setUpdatedBy(auth.getEmployeeInfo().getEmployeeId());
                    entry.setEmployee(employeeId);
                    return vacationRepo.save(entry).flatMap(vacation -> {
                        var history = mapper.history(vacation);
                        history.setCreatedAt(now);
                        history.setCreatedBy(auth.getEmployeeInfo().getEmployeeId());
                        history.setVacationId(vacation.getId());
                        return historyRepo.save(history).map(VacationEntry.VacationHistoryEntry::getVacationId);
                    });
                });
    }


    @Transactional(readOnly = true)
    public Flux<VacPlanningPeriodDto> getOpenPlanningPeriods(AuthContext auth) {
        return planningPeriodRepo.findOpened().map(mapper::fromEntry);
    }

    @Transactional
    public Mono<Integer> openPlanningPeriod(AuthContext auth, VacPlanningPeriodOpenBody body) {
        log.info("Start vacation planning period {} by {}", body.getYear(), auth.getUsername());
        var year = body.getYear();
        var now = dateTimeService.now();
        return validator.validateCanStartAndClosePlanningPeriod(auth)
                .flatMap(v -> planningPeriodRepo.findById(year))
                .switchIfEmpty(Mono.just(new VacPlanningPeriodEntry(year, now, auth.getEmployeeInfo().getEmployeeId(), null, null, null)))
                .flatMap(period -> {
                    if (period.getOpenedAt() != null) {
                        return Mono.error(new BusinessError("errors.vac_planning_period.already.opened", Integer.toString(year)));
                    }
                    return planningPeriodRepo.save(period);
                })
                .map(VacPlanningPeriodEntry::getYear);
    }

    @Transactional
    public Mono<Integer> closePlanningPeriod(AuthContext auth, VacPlanningPeriodCloseBody body) {
        log.info("Close vacation planning period {} by {}", body.getYear(), auth.getUsername());
        var year = body.getYear();
        var now = dateTimeService.now();
        return validator.validateCanStartAndClosePlanningPeriod(auth)
                .flatMap(v -> planningPeriodRepo.findById(year))
                .switchIfEmpty(BusinessErrorFactory.entityNotFound("vac_planning_period", Integer.toString(year)))
                .flatMap(period -> {
                    period.setClosedAt(now);
                    period.setClosedBy(auth.getEmployeeInfo().getEmployeeId());
                    return planningPeriodRepo.save(period);
                })
                .map(VacPlanningPeriodEntry::getYear);
    }

    /**
     * @param filteredYears
     * @return filteredYears if not empty or last 3 years include current one
     */
    public List<Integer> yearsOrDefault(List<Integer> filteredYears) {
        if (filteredYears.isEmpty()) {
            var currentYear = dateTimeService.now().getYear();
            return Arrays.asList(currentYear - 1, currentYear, currentYear + 1);
        } else {
            return filteredYears;
        }
    }

    private Mono<Boolean> validateOpenedPlanningPeriod(int year) {
        return planningPeriodRepo.findById(year)
                .filter(period -> period.getOpenedAt() != null && period.getClosedAt() == null)
                .switchIfEmpty(Mono.error(new BusinessError("errors.vac_planning_period.not.opened", Integer.toString(year))))
                .map(period -> true);
    }

}
