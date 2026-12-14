package com.routely.api;

import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;

final class ApiSupport {
 static final String NOW=""; private ApiSupport(){}
 static String now(){return Instant.now().toString();} static String id(){return UUID.randomUUID().toString();}
 static String env(String k,String d){return System.getenv().getOrDefault(k,d);} static int intEnv(String k,int d){try{return Integer.parseInt(env(k,""+d));}catch(Exception e){return d;}}
 static Map<String,Object> map(Object... kv){Map<String,Object> m=new LinkedHashMap<>();for(int i=0;i<kv.length;i+=2)m.put((String)kv[i],kv[i+1]);return m;}
 static Map<String,Object> row(JdbcTemplate db,String table,String id){List<Map<String,Object>> x=db.queryForList("select * from "+table+" where id=?",id);return x.isEmpty()?null:x.get(0);}
 static List<Map<String,Object>> rows(JdbcTemplate db,String sql,Object...args){return db.queryForList(sql,args);}
 static void audit(JdbcTemplate db,String actor,String action,String type,String entity,Object details){db.update("insert into audit_logs(id,actor_id,action,entity_type,entity_id,details_json,created_at) values(?,?,?,?,?,?,?)",id(),actor,action,type,entity,Json.write(details==null?Map.of():details),now());}
 static void insert(JdbcTemplate db,String table,Map<String,Object> values){StringJoiner cols=new StringJoiner(","),qs=new StringJoiner(",");values.keySet().forEach(k->{cols.add(k);qs.add("?");});db.update("insert into "+table+"("+cols+") values("+qs+")",values.values().toArray());}
 static void update(JdbcTemplate db,String table,String id,Map<String,Object> values){if(values.isEmpty())return;StringJoiner s=new StringJoiner(",");values.keySet().forEach(k->s.add(k+"=?"));List<Object>a=new ArrayList<>(values.values());a.add(id);db.update("update "+table+" set "+s+" where id=?",a.toArray());}
 static void afterCommit(Runnable action){
  if(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()){
   org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(new org.springframework.transaction.support.TransactionSynchronization(){
    @Override public void afterCommit(){action.run();}
   });
  }else action.run();
 }
 static ResponseStatusException err(HttpStatus status,String msg){return new ResponseStatusException(status,msg);}
 static String required(Map<String,Object>b,String k){Object v=b.get(k);if(v==null||v.toString().isBlank())throw err(HttpStatus.UNPROCESSABLE_ENTITY,k+" is required");return v.toString();}
 static double num(Map<String,Object>b,String k,double def){try{return Double.parseDouble(String.valueOf(b.get(k)));}catch(Exception e){return def;}}
 static int integer(Map<String,Object>b,String k,int def){try{return Integer.parseInt(String.valueOf(b.get(k)));}catch(Exception e){return def;}}
 static String str(Map<String,Object>b,String k,String d){Object v=b.get(k);return v==null?d:v.toString();}
 static Boolean bool(Map<String,Object>b,String k,boolean d){Object v=b.get(k);return v==null?d:truth(v);}
 static boolean truth(Object v){if(v==null)return false;if(v instanceof Boolean b)return b;if(v instanceof Number n)return n.intValue()!=0;String s=v.toString().trim();return s.equalsIgnoreCase("true")||s.equals("1")||s.equalsIgnoreCase("yes");}
 static double coord(Object v,String name,double min,double max){if(v==null||v.toString().isBlank())throw err(HttpStatus.UNPROCESSABLE_ENTITY,name+" is required");try{double d=Double.parseDouble(v.toString().trim());if(!Double.isFinite(d)||d<min||d>max)throw err(HttpStatus.UNPROCESSABLE_ENTITY,name+" must be between "+min+" and "+max);return d;}catch(ResponseStatusException e){throw e;}catch(Exception e){throw err(HttpStatus.UNPROCESSABLE_ENTITY,name+" must be a valid number");}}
 static int intVal(Object v,String name,int min,int def){if(v==null||v.toString().isBlank())return def;try{int n=Integer.parseInt(v.toString().trim());if(n<min)throw err(HttpStatus.UNPROCESSABLE_ENTITY,name+" must be at least "+min);return n;}catch(ResponseStatusException e){throw e;}catch(Exception e){throw err(HttpStatus.UNPROCESSABLE_ENTITY,name+" must be a valid integer");}}
 static String iso(Object x){if(x==null)return null;String s=x.toString().trim();if(s.isEmpty())return null;try{return Instant.parse(s).toString();}catch(Exception ignored){}try{return OffsetDateTime.parse(s).toInstant().toString();}catch(Exception ignored){}try{return LocalDateTime.parse(s.replace(" ","T")).toInstant(ZoneOffset.UTC).toString();}catch(Exception ignored){}try{return LocalDate.parse(s).atStartOfDay(ZoneOffset.UTC).toInstant().toString();}catch(Exception ignored){}return s;}
 static String email(String s){return s==null?null:s.trim().toLowerCase(Locale.ROOT);}
 static String sha(String s){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new RuntimeException(e);}}
 static double distance(double aLat,double aLon,double bLat,double bLon){double p1=Math.toRadians(aLat),p2=Math.toRadians(bLat),dp=Math.toRadians(bLat-aLat),dl=Math.toRadians(bLon-aLon);double h=Math.sin(dp/2)*Math.sin(dp/2)+Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)*Math.sin(dl/2);return 6371.0088*2*Math.asin(Math.min(1.0,Math.sqrt(h)));}
 static String secret(){String s=env("JWT_SECRET","");if(s.isBlank())s="routely-development-secret-change-me-please-0123456789";if(s.getBytes(StandardCharsets.UTF_8).length<32)s=(s+"01234567890123456789012345678901").substring(0,32);return s;}
 static String token(String sub,String type,long seconds){return Jwts.builder().subject(sub).claim("type",type).issuedAt(new Date()).expiration(new Date(System.currentTimeMillis()+seconds*1000)).signWith(Keys.hmacShaKeyFor(secret().getBytes(StandardCharsets.UTF_8)),Jwts.SIG.HS256).compact();}
 static Claims claims(String token){try{return Jwts.parser().verifyWith(Keys.hmacShaKeyFor(secret().getBytes(StandardCharsets.UTF_8))).build().parseSignedClaims(token).getPayload();}catch(Exception e){return null;}}
 static Map<String,Object> userOut(Map<String,Object> u){return map("id",u.get("id"),"email",u.get("email"),"full_name",u.get("full_name"),"role",u.get("role"),"is_active",truth(u.get("is_active")));}
 static Map<String,Object> user(JdbcTemplate db,HttpServletRequest req,String... roles){String h=req.getHeader("Authorization");if(h==null||!h.startsWith("Bearer "))throw err(HttpStatus.UNAUTHORIZED,"Not authenticated");Claims c=claims(h.substring(7));if(c==null||!"access".equals(c.get("type")))throw err(HttpStatus.UNAUTHORIZED,"Invalid access token");Map<String,Object> u=row(db,"users",c.getSubject());if(u==null||!truth(u.get("is_active")))throw err(HttpStatus.UNAUTHORIZED,"Inactive user");if(roles.length>0&&!Arrays.asList(roles).contains(String.valueOf(u.get("role"))))throw err(HttpStatus.FORBIDDEN,"Insufficient role");return u;}
 static String cookie(String token){return "routely_refresh="+token+"; Path=/api/v1/auth; HttpOnly; Max-Age="+(intEnv("JWT_REFRESH_DAYS",14)*86400)+"; SameSite="+env("COOKIE_SAMESITE","lax")+(Boolean.parseBoolean(env("COOKIE_SECURE","false"))?"; Secure":"");}
 static String clearCookie(){return "routely_refresh=; Path=/api/v1/auth; HttpOnly; Max-Age=0; SameSite="+env("COOKIE_SAMESITE","lax")+(Boolean.parseBoolean(env("COOKIE_SECURE","false"))?"; Secure":"");}
 static boolean passwordMatches(String raw,String encoded,PasswordEncoder encoder){
  if(encoded==null)return false;
  if(!encoded.startsWith("$bcrypt-sha256$"))return encoder.matches(raw,encoded);
  try{
   String[] parts=encoded.split("\\$",-1);if(parts.length!=5)return false;
   String metadata=parts[2],salt=parts[3],checksum=parts[4],type;int rounds,version;
   if(metadata.startsWith("v=")){String[] fields=metadata.split(",");version=Integer.parseInt(fields[0].substring(2));type=fields[1].substring(2);rounds=Integer.parseInt(fields[2].substring(2));}
   else{version=1;String[] fields=metadata.split(",");type=fields[0];rounds=Integer.parseInt(fields[1]);}
   byte[] digest;
   if(version==1)digest=java.security.MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
   else if(version==2){javax.crypto.Mac mac=javax.crypto.Mac.getInstance("HmacSHA256");mac.init(new javax.crypto.spec.SecretKeySpec(salt.getBytes(StandardCharsets.US_ASCII),"HmacSHA256"));digest=mac.doFinal(raw.getBytes(StandardCharsets.UTF_8));}
   else return false;
   String prehash=Base64.getEncoder().encodeToString(digest);
   String bcrypt="$"+type+"$"+String.format(Locale.ROOT,"%02d",rounds)+"$"+salt+checksum;
   return encoder.matches(prehash,bcrypt);
  }catch(Exception ignored){return false;}
 }
 static Map<String,Object> entity(JdbcTemplate db,String table,String id,String notFound){Map<String,Object>x=row(db,table,id);if(x==null)throw err(HttpStatus.NOT_FOUND,notFound);return x;}
}
