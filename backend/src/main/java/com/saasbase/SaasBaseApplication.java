package com.saasbase;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class SaasBaseApplication {

	public static void main(String[] args) {
		SpringApplication.run(SaasBaseApplication.class, args);
	}

}
