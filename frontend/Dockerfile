FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY maintenance.html /usr/share/nginx/html/maintenance.html
COPY public/logo.png /usr/share/nginx/html/logo.png

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
