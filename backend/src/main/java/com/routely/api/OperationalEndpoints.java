package com.routely.api;
import org.springframework.boot.CommandLineRunner;import org.springframework.context.annotation.Bean;import org.springframework.context.annotation.Configuration;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.security.crypto.password.PasswordEncoder;import org.springframework.web.bind.annotation.*;import java.util.*;
@Configuration class SeedConfiguration {
 @Bean CommandLineRunner seedOnStartup(JdbcTemplate db,PasswordEncoder encoder) {
  return args -> {
   String email=System.getenv("SEED_ADMIN_EMAIL"),password=System.getenv("SEED_ADMIN_PASSWORD");
   if(email==null||email.isBlank()||password==null||password.length()<12)return;
   ensureUser(db,encoder,email,password,ApiSupport.env("SEED_ADMIN_NAME","Routely Administrator"),"admin");
   if(!List.of("1","true","yes","on").contains(ApiSupport.env("SEED_DEMO_DATA","false").toLowerCase(Locale.ROOT)))return;

   String driverEmail=System.getenv("SEED_DRIVER_EMAIL"),driverPassword=System.getenv("SEED_DRIVER_PASSWORD");
   String dispatcherEmail=ApiSupport.env("SEED_DISPATCHER_EMAIL","dispatcher@routely.local");
   String dispatcherPassword=ApiSupport.env("SEED_DISPATCHER_PASSWORD",password);
   if(driverEmail==null||driverPassword==null||driverPassword.length()<12)return;

   String driverId=ensureUser(db,encoder,driverEmail,driverPassword,
           ApiSupport.env("SEED_DRIVER_NAME","Routely Demo Driver"),"driver");
   ensureUser(db,encoder,dispatcherEmail,dispatcherPassword,
           ApiSupport.env("SEED_DISPATCHER_NAME","Routely Dispatcher"),"dispatcher");
   ensureDriverProfile(db,driverId);
   seedAdditionalDrivers(db);
   seedDepot(db);
   seedVehicles(db);
   seedOrders(db);
  };
 }

 String ensureUser(JdbcTemplate db,PasswordEncoder encoder,String email,String password,String name,String role) {
  String normalized=email.trim().toLowerCase(Locale.ROOT);
  var old=db.queryForList("select * from users where lower(email)=?",normalized);
  if(!old.isEmpty())return ""+old.get(0).get("id");
  if(password.length()<12)return "";
  String id=ApiSupport.id();
  ApiSupport.insert(db,"users",ApiSupport.map("id",id,"email",normalized,"full_name",name,
          "password_hash",encoder.encode(password),"role",role,"is_active",true,"created_at",ApiSupport.now()));
  return id;
 }

 void ensureDriverProfile(JdbcTemplate db,String userId) {
  if(db.queryForList("select id from drivers where user_id=?",userId).isEmpty()) {
   var user=db.queryForList("select * from users where id=?",userId).get(0);
   ApiSupport.insert(db,"drivers",ApiSupport.map("id",ApiSupport.id(),"user_id",userId,
           "name",user.get("full_name"),"email",user.get("email"),"active",true,
           "max_shift_minutes",480,"created_at",ApiSupport.now()));
  }
 }

 void seedAdditionalDrivers(JdbcTemplate db) {
  String[][] drivers={
          {"Routely Demo Driver 2","driver2@routely.example","+1-212-555-0102","450"},
          {"Routely Demo Driver 3","driver3@routely.example","+1-212-555-0103","480"},
          {"Routely Demo Driver 4","driver4@routely.example","+1-212-555-0104","480"},
          {"Routely Demo Driver 5","driver5@routely.example","+1-212-555-0105","510"}
  };
  for(String[] driver:drivers) {
   if(!db.queryForList("select id from drivers where lower(email)=?",driver[1]).isEmpty())continue;
   ApiSupport.insert(db,"drivers",ApiSupport.map("id",ApiSupport.id(),"user_id",null,
           "name",driver[0],"email",driver[1],"phone",driver[2],"active",true,
           "max_shift_minutes",Integer.parseInt(driver[3]),"created_at",ApiSupport.now()));
  }
 }

 void seedDepot(JdbcTemplate db) {
  String name=ApiSupport.env("SEED_DEPOT_NAME","Routely Demo Depot");
  if(db.queryForList("select id from depots where name=?",name).isEmpty())
   ApiSupport.insert(db,"depots",ApiSupport.map("id",ApiSupport.id(),"name",name,
           "address","100 Dispatch Way, Operations City","lat",40.7128,"lon",-74.0060,"active",true));
 }

 void seedVehicles(JdbcTemplate db) {
  String configuredLabel=ApiSupport.env("SEED_VEHICLE_LABEL","Routely Demo Van");
  insertVehicle(db,configuredLabel,100,"van");
  insertVehicle(db,"Routely Demo Truck 2",240,"truck");
  insertVehicle(db,"Routely Demo Van 3",120,"van");
  insertVehicle(db,"Routely Demo Bike 4",20,"bike");
  insertVehicle(db,"Routely Demo Truck 5",300,"truck");
 }

 void insertVehicle(JdbcTemplate db,String label,int capacity,String type) {
  if(db.queryForList("select id from vehicles where label=?",label).isEmpty())
   ApiSupport.insert(db,"vehicles",ApiSupport.map("id",ApiSupport.id(),"label",label,
           "capacity",capacity,"vehicle_type",type,"active",true,"created_at",ApiSupport.now()));
 }

 void seedOrders(JdbcTemplate db) {
  Object[][] orders={
          {"DEMO-1001","Northstar Market","orders@northstar.example","+1-212-555-0201","101 Broadway, New York, NY 10007",40.7127,-74.0060,4,"Grocery delivery"},
          {"DEMO-1002","Harbor Office Supply","receiving@harbor.example","+1-212-555-0202","50 Hudson Street, New York, NY 10013",40.7230,-74.0090,2,"Office supplies"},
          {"DEMO-1003","Cedar Pharmacy","delivery@cedar.example","+1-212-555-0203","200 Park Avenue, New York, NY 10166",40.7540,-73.9770,1,"Handle with care"},
          {"DEMO-1004","Westside Books","orders@westsidebooks.example","+1-212-555-0204","450 Amsterdam Avenue, New York, NY 10024",40.7840,-73.9770,3,"Book shipment"},
          {"DEMO-1005","Greenline Cafe","receiving@greenline.example","+1-212-555-0205","25 Union Square West, New York, NY 10003",40.7359,-73.9911,2,"Restaurant supplies"}
  };
  for(Object[] order:orders) {
   String reference=(String)order[0];
   if(!db.queryForList("select id from orders where reference=?",reference).isEmpty())continue;
   String now=ApiSupport.now();
   ApiSupport.insert(db,"orders",ApiSupport.map("id",ApiSupport.id(),"reference",reference,
           "customer_id",null,"customer_name",order[1],"customer_email",order[2],
           "customer_phone",order[3],"address",order[4],"lat",order[5],"lon",order[6],
           "demand",order[7],"service_minutes",10,"status","pending","notes",order[8],
           "created_at",now,"updated_at",now));
  }
 }
}
@RestController class HealthController {final JdbcTemplate db;HealthController(JdbcTemplate d){db=d;}@GetMapping("/health") Object health(){db.queryForObject("select 1",Integer.class);return ApiSupport.map("status","ok","service","routely-api","database","ok","docs","/docs");}}
