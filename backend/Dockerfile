FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace
COPY backend/pom.xml ./pom.xml
COPY backend/src ./src
RUN mvn -q -DskipTests package

FROM eclipse-temurin:21-jre-jammy
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* && mkdir -p /app/storage
COPY --from=build /workspace/target/routely-api-1.0.0.jar /app/routely-api.jar
ENV UPLOAD_DIR=/app/storage SERVER_PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=4s --start-period=25s --retries=10 CMD curl -fsS http://127.0.0.1:8000/health || exit 1
ENTRYPOINT ["java","-jar","/app/routely-api.jar"]
