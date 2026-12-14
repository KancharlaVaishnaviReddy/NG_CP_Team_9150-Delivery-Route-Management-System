package com.routely.api;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.jdbc.DataSourceProperties;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.ResponseEntity;
import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.util.*;

@SpringBootApplication
public class RoutelyApplication {
 public static void main(String[] args){SpringApplication.run(RoutelyApplication.class,args);}
 @Bean PasswordEncoder passwordEncoder(){return new BCryptPasswordEncoder();}
 @Bean DataSource dataSource(){
  String raw=System.getenv().getOrDefault("APP_DATABASE_URL","sqlite:///./routely-dev.db");
  if(raw.startsWith("postgresql+psycopg://"))raw=raw.replace("postgresql+psycopg://","jdbc:postgresql://");
  else if(raw.startsWith("postgresql://"))raw=raw.replace("postgresql://","jdbc:postgresql://");
  else if(raw.startsWith("sqlite:///")){String p=raw.substring("sqlite:///".length());raw="jdbc:sqlite:"+p;}
  DriverManagerDataSource ds=new DriverManagerDataSource();ds.setUrl(raw);
  if(raw.startsWith("jdbc:postgresql:")){ds.setDriverClassName("org.postgresql.Driver");String user=System.getenv("POSTGRES_USER"),pass=System.getenv("POSTGRES_PASSWORD");if(user!=null)ds.setUsername(user);if(pass!=null)ds.setPassword(pass);}
  else ds.setDriverClassName("org.sqlite.JDBC");return ds;
 }
 @Bean WebMvcConfigurer cors(){return new WebMvcConfigurer(){public void addCorsMappings(CorsRegistry r){String origins=System.getenv().getOrDefault("CORS_ORIGINS","http://localhost:3000,http://localhost:5173");r.addMapping("/**").allowedOrigins(origins.split(",")).allowedMethods("GET","POST","PUT","PATCH","DELETE","OPTIONS").allowedHeaders("Authorization","Content-Type").allowCredentials(true);}};}
}
@RestControllerAdvice
class ApiErrors {
 @ExceptionHandler(ResponseStatusException.class) ResponseEntity<?> status(ResponseStatusException e){return ResponseEntity.status(e.getStatusCode()).body(Map.of("detail",e.getReason()==null?"Request failed":e.getReason()));}
 @ExceptionHandler(Exception.class) ResponseEntity<?> other(Exception e){e.printStackTrace();return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("detail","Internal server error"));}
}
