# Splinefy σε Nginx: τραβάει τον κώδικα από το GitHub και τον ενημερώνει μόνο του.
FROM nginx:1.29-alpine

RUN apk add --no-cache git

ENV REPO_URL=https://github.com/eftouxis/Splinefy.git \
    BRANCH=main \
    INTERVAL=120

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY splinefy-sync.sh /usr/local/bin/splinefy-sync
COPY start.sh /usr/local/bin/splinefy-start
RUN chmod +x /usr/local/bin/splinefy-sync /usr/local/bin/splinefy-start \
 && mkdir -p /srv/splinefy

VOLUME /srv/splinefy
EXPOSE 8080

HEALTHCHECK --interval=60s --timeout=5s --start-period=60s \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/index.html || exit 1

CMD ["/usr/local/bin/splinefy-start"]
