# Coolify (Build Pack: Dockerfile). Set env: N8N_BASE dan FP_REVIEW_TOKEN (lihat README bagian FP Ascend).
FROM nginx:1.31-alpine
ENV N8N_BASE=https://n8.waruna-group.co.id
COPY deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/10-fp-token-info.sh /docker-entrypoint.d/10-fp-token-info.sh
RUN chmod 755 /docker-entrypoint.d/10-fp-token-info.sh
COPY index.html pph.js pph.css fpr.js pph21.js pph21.css /usr/share/nginx/html/
COPY assets /usr/share/nginx/html/assets
EXPOSE 80
