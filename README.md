# api-58cba822
Expose POST /links which accepts a JSON body with a url field, validates it is an absolute http or https URL with a host, generates a unique short code, stores the mapping, and returns JSON with code and shortUrl. Expose GET /:code which looks up the code and responds with HTTP 302 and a Location he
