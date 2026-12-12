FROM python:3.13-slim
WORKDIR /app
COPY trackerServer ./trackerServer
ENV TRACKER_DB_PATH=/data/tracker.sqlite
EXPOSE 7878 8080
CMD ["python", "-m", "trackerServer.server"]
