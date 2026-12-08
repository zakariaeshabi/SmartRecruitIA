FROM eclipse-temurin:17-jre-jammy
WORKDIR /app
RUN groupadd --gid 10001 smartrecruit && useradd --uid 10001 --gid smartrecruit --no-create-home smartrecruit && mkdir /app/uploads && chown smartrecruit:smartrecruit /app/uploads
COPY target/backend-0.0.1-SNAPSHOT.jar app.jar
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70","-Duser.timezone=Africa/Casablanca","-jar","/app/app.jar"]
