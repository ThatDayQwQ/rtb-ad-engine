# 后端镜像（两阶段）：只构建 Java 工程，前端 frontend/ 完全不进这个镜像。
# 前端是独立工程，将来单独打镜像 / 交给反代层托管，两边发布节奏互不影响。

# ---------------------------------------------------------------------
# 阶段 1：用带 JDK 17 的 Maven 镜像打包
# 本机 JAVA_HOME 是 JDK 25，Lombok 1.18.30 与它不兼容（会报一堆
# 「找不到符号: 变量 log」）。用镜像内的 JDK 17 天然绕开，不用改 pom。
# ---------------------------------------------------------------------
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /build

# 先只拷 pom，让依赖层可缓存；go-offline 拉不全也无妨，package 会补齐
COPY pom.xml .
RUN mvn -B -q dependency:go-offline || true

COPY src ./src
RUN mvn -B -DskipTests package

# ---------------------------------------------------------------------
# 阶段 2：只带 JRE 与 jar
# ---------------------------------------------------------------------
FROM eclipse-temurin:17-jre AS runtime

# healthcheck 用 curl 打 /actuator/health（已在 WebMvcConfig 白名单放行）
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=build /build/target/*.jar app.jar

EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
