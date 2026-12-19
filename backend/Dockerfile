# Package only the JAR verified by Maven. See .dockerignore.
FROM eclipse-temurin:17-jre-jammy@sha256:fd8fcfc0a08450cb9989b780d5c2d4e62d10d94bb7a0624e41d5431dc09fbaf9
RUN apt-get -o Acquire::Retries=3 update && DEBIAN_FRONTEND=noninteractive apt-get upgrade -y --no-install-recommends && apt-get clean && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/smartrecruit
RUN mkdir uploads && chown 10001:10001 uploads
COPY --chown=10001:10001 target/backend-0.0.1-SNAPSHOT.jar application.jar
USER 10001:10001
ENV SERVER_ADDRESS=0.0.0.0 SERVER_PORT=18080 UPLOAD_DIR=/opt/smartrecruit/uploads
EXPOSE 18080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70.0", "-Duser.timezone=Africa/Casablanca", "-jar", "application.jar"]
