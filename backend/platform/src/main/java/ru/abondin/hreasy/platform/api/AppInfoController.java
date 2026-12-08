package ru.abondin.hreasy.platform.api;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Exposes Platform build metadata to authenticated web users.
 */
@RestController
public class AppInfoController {
    private final AppInfoDto info;

    public AppInfoController(@Value("${info.app.version}") String version,
                             @Value("${info.app.build-number}") String buildNumber) {
        this.info = new AppInfoDto(version, buildNumber);
    }

    /** Returns the version and build number of the running Platform. */
    @GetMapping("/api/v1/app-info")
    public AppInfoDto appInfo() {
        return info;
    }

    public record AppInfoDto(String version, String buildNumber) {
    }
}
