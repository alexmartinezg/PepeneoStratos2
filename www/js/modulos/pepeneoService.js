angular.module("detalle.services", [])

// 1. CONSTANTE GLOBAL (La URL de tu API y variables globales)
.constant("API_CONFIG", {
  url: "",
  sucursal_global: 0
})

// 2. INTERCEPTOR HTTP
.config(["$httpProvider", "API_CONFIG", function ($httpProvider, API_CONFIG) {
  $httpProvider.interceptors.push([
    "$q",
    "$injector",
    function ($q, $injector) {
      var isRefreshing = false;
      var pendingRequests = [];

      function processPendingRequests(token) {
        while (pendingRequests.length) {
          var deferred = pendingRequests.shift();
          if (token) {
            deferred.resolve(token);
          } else {
            deferred.reject("No se pudo refrescar el token");
          }
        }
      }

      return {
        request: function (config) {
          var token = localStorage.getItem("accessToken");
          if (token && config.url && config.url.includes(API_CONFIG.url)) {
            if (!config.url.includes("/login") && !config.url.includes("/refresh")) {
              config.headers.Authorization = "Bearer " + token;
              config.headers.Accept = "application/json";
            }
          }
          return config;
        },

        responseError: function (rejection) {
          var originalRequest = rejection.config;

          if (
            rejection.status === 401 &&
            originalRequest.url &&
            !originalRequest.url.includes("/login") &&
            !originalRequest.url.includes("/refresh")
          ) {
            console.log("Token expirado detectado - intentando refrescar");

            if (!isRefreshing) {
              isRefreshing = true;
              var refreshToken = localStorage.getItem("refreshToken");

              if (!refreshToken) {
                console.error("No hay refresh token disponible");
                isRefreshing = false;

                localStorage.removeItem("accessToken");
                localStorage.removeItem("refreshToken");
                localStorage.removeItem("accessTokenTimestamp");

                alert("Su sesión ha expirado. Por favor, inicie sesión nuevamente.");
                return $q.reject(rejection);
              }

              var $http = $injector.get("$http");
              console.log("Ejecutando refresh de token...");

              return $http.post(API_CONFIG.url + "/refresh", { token: refreshToken })
                .then(function (response) {
                  console.log("Token refrescado exitosamente");
                  if (response.data.accessToken) {
                    localStorage.setItem("accessToken", response.data.accessToken);
                    localStorage.setItem("accessTokenTimestamp", Date.now());

                    processPendingRequests(response.data.accessToken);
                    isRefreshing = false;

                    originalRequest.headers.Authorization = "Bearer " + response.data.accessToken;
                    return $http(originalRequest);
                  } else {
                    throw new Error("No se recibió accessToken");
                  }
                })
                .catch(function (error) {
                  console.error("Error al refrescar token:", error);
                  isRefreshing = false;
                  processPendingRequests(null);

                  localStorage.removeItem("accessToken");
                  localStorage.removeItem("refreshToken");
                  localStorage.removeItem("accessTokenTimestamp");

                  alert("Su sesión ha expirado. Por favor, inicie sesión nuevamente.");
                  return $q.reject(rejection);
                });
            } else {
              console.log("Refresh en curso, encolando petición...");
              var deferred = $q.defer();
              pendingRequests.push(deferred);

              return deferred.promise.then(function (token) {
                originalRequest.headers.Authorization = "Bearer " + token;
                var $http = $injector.get("$http");
                return $http(originalRequest);
              });
            }
          }
          return $q.reject(rejection);
        }
      };
    }
  ]);
}])

// 3. FACTORY PEPENEO SERVICE
.factory("pepeneoService", ["$http", "$q", "API_CONFIG", function ($http, $q, API_CONFIG) {
  var refreshInterval = null;
  var isScreenActive = true;
  var isRefreshingToken = false;

  var service = {};

  // Función centralizada para manejar la expiración
  service.cerrarSesion = function () {
    console.log("=== SESIÓN CADUCADA ===");
    service.stopAutoRefresh();

    // Limpiar tokens para forzar un nuevo login en la próxima petición
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("accessTokenTimestamp");

    // Mostrar únicamente la alerta
    alert("Tu sesión ha finalizado por seguridad. Por favor, vuelve a iniciar sesión.");
  };

  service.login = function (usuario, password) {
    var servidor = localStorage.getItem("ip");

    // Diccionario para mapear cada servidor con su URL de API correspondiente
    var apiUrls = {
      "fa00.ccc.priv": "https://fa-api.3c.group", // Honduras
      "cr00.ccc.priv": "https://cr-api.3c.group", // Costa Rica
      "fp00.ccc.priv": "https://fp-api.3c.group", // Panamá
      "fm00.ccc.priv": "https://fm-api.3c.group", // México
      "fg00.ccc.priv": "https://fg-api.3c.group", // Guatemala
      "fe00.ccc.priv": "https://fe-api.3c.group", // El Salvador
      "fd.ccc.priv":   "https://fd-api.3c.group", // República Dominicana
      "fv00.ccc.priv": "https://fv-api.3c.group"  // Nicaragua
    };

    // Se asigna la URL mapeada, o una por defecto (Honduras) si el valor no coincide
    API_CONFIG.url = apiUrls[servidor] || "https://fa-api.3c.group";

    console.log("Servidor:", servidor);
    console.log("API URL:", API_CONFIG.url);

    var user = usuario || localStorage.getItem("user");
    var pass = password || localStorage.getItem("pass");

    console.log("=== INICIANDO LOGIN ===");
    console.log("Usuario:", user);

    if (!user || !pass) {
      console.error("ERROR: No existen credenciales en localStorage");
      return $q.reject({
        status: 400,
        message: "No hay usuario o contraseña almacenados"
      });
    }

    var data = {
      usuario: user,
      password: pass,
      sucursal: API_CONFIG.sucursal_global,
      clientIP: "1.1.1.1",
      socketExists: false
    };

    return $http.post(API_CONFIG.url + "/login", data)
      .then(function (response) {
        console.log("=== LOGIN EXITOSO ===");
        if (response.data.accessToken) {
          localStorage.setItem("accessToken", response.data.accessToken);
          localStorage.setItem("accessTokenTimestamp", Date.now());
        }
        if (response.data.refreshToken) {
          localStorage.setItem("refreshToken", response.data.refreshToken);
        }
        return response.data;
      })
      .catch(function (error) {
        console.error("=== ERROR EN LOGIN ===");
        throw error;
      });
  };

  service.refreshToken = function () {
    if (isRefreshingToken) {
      return $q.reject("Refresco en curso");
    }

    var refreshToken = localStorage.getItem("refreshToken");
    if (!refreshToken) {
      service.cerrarSesion();
      return $q.reject("No hay refresh token disponible");
    }

    isRefreshingToken = true;
    console.log("=== REFRESCANDO TOKEN ===");

    return $http.post(API_CONFIG.url + "/refresh", { token: refreshToken })
      .then(function (response) {
        console.log("=== TOKEN REFRESCADO EXITOSAMENTE ===");
        if (response.data.accessToken) {
          localStorage.setItem("accessToken", response.data.accessToken);
          localStorage.setItem("accessTokenTimestamp", Date.now());
        }
        isRefreshingToken = false;
        return response.data;
      })
      .catch(function (error) {
        console.error("=== ERROR AL REFRESCAR TOKEN ===", error);
        isRefreshingToken = false;
        service.cerrarSesion(); // Lanza la alerta en lugar de reintentar
        return $q.reject(error);
      });
  };

  service.startAutoRefresh = function () {
    if (refreshInterval) {
      clearInterval(refreshInterval);
    }
    console.log("INICIANDO ACTUALIZACIÓN AUTOMÁTICA DE TOKEN");
    refreshInterval = setInterval(function () {
      if (isScreenActive && !isRefreshingToken) {
        service.refreshToken().catch(function(err) { console.error(err); });
      }
    }, 7200000); // 2 horas
  };

  service.stopAutoRefresh = function () {
    if (refreshInterval) {
      clearInterval(refreshInterval);
      refreshInterval = null;
      console.log("Actualización automática de token DETENIDA");
    }
  };

  service.checkTokenStatus = function () {
    var accessToken = localStorage.getItem("accessToken");
    var timestamp = localStorage.getItem("accessTokenTimestamp");
    if (accessToken && timestamp) {
      var tokenAge = Date.now() - parseInt(timestamp);
      var timeUntilRefresh = 7200000 - tokenAge;
      console.log("Tiempo para próximo refresco:", (timeUntilRefresh / (1000 * 60)).toFixed(0), "minutos");
    }
  };

  service.iniciarPepeneo = async function (facturaParametro, sucursalParametro) {
    await service.asegurarToken();

    let token = localStorage.getItem("fa_access_token") || localStorage.getItem("accessToken");
    // Compatible con detalle normal (sin parametros) y consolidado (factura real).
    // Nunca modificar cod_venta global para iniciar otra factura.
    let factura = facturaParametro !== undefined && facturaParametro !== null
      ? String(facturaParametro) : localStorage.getItem("cod_venta");
    let sucursal = sucursalParametro !== undefined && sucursalParametro !== null
      ? sucursalParametro : localStorage.getItem("sucursal");

    if (!token || !factura || !sucursal) {
      console.error("Detalle del fallo - Token:", token, "Factura (cod_venta):", factura, "Sucursal:", sucursal);
      alert("Faltan datos (token, factura o sucursal de la factura)");
      return Promise.reject("Faltan datos");
    }

    let config = {
      url: API_CONFIG.url + "/pepeneo/registrarInicioPepeneo",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": `Bearer ${token}`,
      },
      data: { factura: factura, sucursal: sucursal },
    };

    try {
      let res = await $http(config);
      return res.data;
    } catch (error) {
      console.error("ERROR iniciarPepeneo:", error);
      throw error;
    }
  };
service.obtenerDetalleCompra = async function (com) {

  await service.asegurarToken();

  var token =
    localStorage.getItem("fa_access_token") ||
    localStorage.getItem("accessToken");

  if (!token) {
    console.error("No existe token para obtener detalle de compra");
    return Promise.reject("No existe token");
  }

  if (!com) {
    console.error("No se recibió el código de compra");
    return Promise.reject("No se recibió el código de compra");
  }

  var sucursales = API_CONFIG.sucursal_global || 0;

  var urlDetalle =
    API_CONFIG.url +
    "/PepeneoCompras/compras/detalle?sucursales=" +
    encodeURIComponent(sucursales) +
    "&com=" +
    encodeURIComponent(com);

  console.log("==========================================");
  console.log("CARGANDO DETALLE DE COMPRA");
  console.log("Sucursal:", sucursales);
  console.log("Compra:", com);
  console.log("URL:", urlDetalle);
  console.log("==========================================");

  var config = {
    url: urlDetalle,
    method: "GET",
    headers: {
      "Accept": "application/json",
      "Authorization": "Bearer " + token
    }
  };

  try {

    var res = await $http(config);

    console.log("==========================================");
    console.log("RESPUESTA DETALLE COMPRA");
    console.log("Compra:", com);
    console.log(res.data);
    console.log("==========================================");

    return res.data;

  } catch (error) {

    console.error("==========================================");
    console.error("ERROR OBTENIENDO DETALLE COMPRA");
    console.error("Compra:", com);
    console.error(error);
    console.error("==========================================");

    throw error;
  }
};
  service.asegurarToken = function () {
    var deferred = $q.defer();
    var token = localStorage.getItem("accessToken");

    if (token) {
      deferred.resolve(token);
    } else {
      console.log("No hay token, intentando recuperar sesión...");
      service.login()
        .then(function (response) {
          if (!response.accessToken) {
            deferred.reject("El login no devolvió accessToken");
            return;
          }
          deferred.resolve(response.accessToken);
        })
        .catch(function (error) {
          console.error("Fallo recuperación de sesión", error);
          service.cerrarSesion();
          deferred.reject(error);
        });
    }
    return deferred.promise;
  };

  service.listarProductos = async function (factura) {
    await service.asegurarToken();

    let token = localStorage.getItem("fa_access_token") || localStorage.getItem("accessToken");

    if (!token || !factura) {
      alert("Faltan datos (token o factura)");
      return Promise.reject("Faltan datos");
    }

    let sucursal = localStorage.getItem("sucursal") || API_CONFIG.sucursal_global || 0;
    let urlListar = API_CONFIG.url + "/pepeneo/listarProductos?sucursal=" + sucursal + "&factura=" + factura;

    let config = {
      url: urlListar,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "Authorization": `Bearer ${token}`
      },
      data: {}
    };

    try {
      let horaInicio = new Date().toLocaleTimeString();
      console.log(`%c[Pepeneo] Inicio registrado a las: ${horaInicio}`, "color: #00ff00; font-weight: bold;");
      let res = await $http(config);
      return res.data;
    } catch (error) {
      console.error("ERROR listarProductos:", error);
      throw error;
    }
  };

  document.addEventListener("visibilitychange", function () {
    isScreenActive = !document.hidden;
    if (isScreenActive) {
      var timestamp = localStorage.getItem("accessTokenTimestamp");
      if (timestamp) {
        var tokenAge = Date.now() - parseInt(timestamp);
        if (tokenAge > 7200000 && !isRefreshingToken) {
          service.refreshToken().catch(function(err) {
            console.error("El refresco al cambiar de pestaña falló.");
          });
        }
      }
    }
  });

  service.obtenerCompras = async function () {
    await service.asegurarToken();
    let sucursal = API_CONFIG.sucursal_global;
    let urlCompras = API_CONFIG.url + "/pepeneoCompras/compras?sucursales=" + sucursal;
    let config = {
      url: urlCompras,
      method: "GET"
    };
    try {
      let res = await $http(config);
      return res.data;
    } catch (error) {
      console.error("ERROR obtenerCompras:", error);
      throw error;
    }
  };

  service.init = function() {
    service.login().then(function () {
      service.startAutoRefresh();
      service.checkTokenStatus();
    }).catch(function () {
      console.error("Inicialización de sesión fallida.");
      service.cerrarSesion();
    });
  };
service.actualizarRecibidas = async function (datosInventario) {

  await service.asegurarToken();

  var token =
    localStorage.getItem("fa_access_token") ||
    localStorage.getItem("accessToken");


  if (!token) {

    console.error(
      "No existe token para actualizar recibidas"
    );

    return Promise.reject(
      "No existe token"
    );
  }


  var sucursales =
    API_CONFIG.sucursal_global;


  if (
    sucursales === undefined ||
    sucursales === null ||
    sucursales === ""
  ) {

    sucursales = 0;
  }


  var urlActualizar =
    API_CONFIG.url +
    "/PepeneoCompras/compras/actualizarRecibidas?sucursales=" +
    encodeURIComponent(
      sucursales
    );


  console.log(
    "=========================================="
  );

  console.log(
    "POST actualizarRecibidas"
  );

  console.log(
    "URL:",
    urlActualizar
  );

  console.log(
    "BODY:"
  );

  console.log(
    JSON.stringify(
      datosInventario,
      null,
      2
    )
  );

  console.log(
    "=========================================="
  );


  var config = {

    url:
      urlActualizar,

    method:
      "POST",

    headers: {

      "Content-Type":
        "application/json",

      "Accept":
        "application/json",

      "Authorization":
        "Bearer " + token
    },

    data:
      datosInventario
  };


  try {

    var res =
      await $http(
        config
      );


    console.log(
      "=========================================="
    );

    console.log(
      "RESPUESTA DEL SERVIDOR"
    );

    console.log(
      "STATUS:",
      res.status
    );

    console.log(
      "DATA:",
      res.data
    );

    console.log(
      "JSON:"
    );

    console.log(
      JSON.stringify(
        res.data,
        null,
        2
      )
    );

    console.log(
      "=========================================="
    );


    return res.data;


  } catch (error) {

    console.error(
      "=========================================="
    );

    console.error(
      "ERROR actualizarRecibidas"
    );

    console.error(
      "STATUS:",
      error.status
    );

    console.error(
      "RESPUESTA:"
    );

    console.error(
      error.data
    );

    console.error(
      "JSON RESPUESTA:"
    );

    console.error(
      JSON.stringify(
        error.data,
        null,
        2
      )
    );


    if (
      error.data &&
      error.data.errors
    ) {

      console.error(
        "ERRORES DE VALIDACIÓN:"
      );

      console.error(
        JSON.stringify(
          error.data.errors,
          null,
          2
        )
      );
    }


    console.error(
      "BODY ENVIADO:"
    );

    console.error(
      JSON.stringify(
        datosInventario,
        null,
        2
      )
    );

    console.error(
      "=========================================="
    );


    throw error;
  }
};
  // Envio consolidado: mismo endpoint y contrato usados por el detalle normal.
  // El backend registra el horario; NO enviamos tiempos desde el dispositivo.
  // Los paquetes se envian de manera secuencial y se confirma cada respuesta.
  service.enviarProductosFactura = function (factura, lista) {
    factura = String(factura || "").trim();
    lista = String(lista || "").replace(/;+$/, "");
    if (!factura || factura === "CONSOLIDADO" || !lista) {
      return $q.reject(new Error("Factura real o lista de productos no valida"));
    }
    if (typeof getServerPath !== "function") {
      return $q.reject(new Error("No existe getServerPath para actualizarPepeneo"));
    }

    // Cada elemento: codigo#cantidad. Sin mezclar productos de otras facturas.
    var entradas = lista.split(";").filter(function (s) { return s.length > 0; });
    var paquetes = [];
    var paqueteActual = "";
    if (entradas.some(function (entrada) { return entrada.length > 7900; })) {
      return $q.reject(new Error("Codigo de producto demasiado largo para el envio"));
    }
    entradas.forEach(function (entrada) {
      var candidato = paqueteActual ? paqueteActual + ";" + entrada : entrada;
      if (candidato.length > 7900 && paqueteActual) {
        paquetes.push(paqueteActual);
        paqueteActual = entrada;
      } else {
        paqueteActual = candidato;
      }
    });
    if (paqueteActual) paquetes.push(paqueteActual);

    var base = getServerPath();
    var separador = base.indexOf("?") >= 0 ? "&" : "?";
    var url = base + separador + "action=actualizarPepeneo&formaEnvio=POST&format=json";

    function enviarPaquete(indice) {
      if (indice >= paquetes.length) {
        return $q.when({ factura: factura, paquetesConfirmados: paquetes.length });
      }
      return $http({
        method: "POST",
        url: url,
        data: {
          usuario: localStorage.getItem("user") || "Desconocido",
          lista: paquetes[indice],
          factura: factura
        },
        headers: { "Content-Type": "application/json" },
        timeout: 15000
      }).then(function (respuesta) {
        if (String(respuesta.data === undefined ? "" : respuesta.data).trim().toUpperCase() !== "OK") {
          return $q.reject(new Error("Respuesta inesperada de API, paquete " +
            (indice + 1) + "/" + paquetes.length + ": " + JSON.stringify(respuesta.data)));
        }
        return enviarPaquete(indice + 1);
      }, function (error) {
        return $q.reject(new Error("Error de conexion/servidor, factura " + factura +
          ", paquete " + (indice + 1) + "/" + paquetes.length +
          ", HTTP " + (error.status || "sin estado")));
      });
    }

    return enviarPaquete(0);
  };

  service.init();
  return service;
}]);
