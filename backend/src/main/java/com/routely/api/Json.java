package com.routely.api;
import com.fasterxml.jackson.databind.ObjectMapper;import java.util.*;
final class Json {static final ObjectMapper M=new ObjectMapper().findAndRegisterModules();static String write(Object o){try{return M.writeValueAsString(o);}catch(Exception e){return "{}";}}@SuppressWarnings("unchecked")static Map<String,Object> obj(Object s){try{return M.readValue(String.valueOf(s),Map.class);}catch(Exception e){return new HashMap<>();}}}
