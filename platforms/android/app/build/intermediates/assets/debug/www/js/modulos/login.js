angular.module('login.controllers', ['ngCordova'])
    .controller('LoginCtrl', function ($scope, $timeout, $stateParams, $ionicLoading, $state, $http, $ionicHistory, $cordovaToast, ionicMaterialInk, pepeneoService) {
        $scope.credenciales = {}
        $(document).unbind('keypress');
        $scope.$on('$ionicView.enter', function (e) {
            if (localStorage.getItem('user') != null && localStorage.getItem('user') != 'undefined') {
                $state.go('app.home');
            }
        });
        $scope.login = function () {
            localStorage.setItem('ip', $scope.credenciales.ip);
            if (
                typeof ($scope.credenciales.user) != 'undefined' &&
                typeof ($scope.credenciales.pass) != 'undefined'
            ) {
                $ionicLoading.show({
                    content: 'Ingresando...',
                    animation: 'fade-in',
                    showBackdrop: false,
                    maxWidth: 200,
                    showDelay: 0
                });
                if (localStorage.getItem("desarrollo") == 1) {
                    var url = getServerPath() + 'motorista/login_pepeneo';
                } else {
                    var url = getServerPath() + '&action=ingresarAlSistema&format=json&formaEnvio=POST';
                }
                var data = {
                    usuario: $scope.credenciales.user,
                    password: $scope.credenciales.pass
                };
                // LOGIN ACTUAL
                $http.post(url, data)
                    .success(function (data, status, headers, config) {
                        if (data[0].acceso != 0) {
                            // LOGIN PEPENEO
                            pepeneoService.login(
                                $scope.credenciales.user,
                                $scope.credenciales.pass
                            )
                            .then(function (response) {
                                console.log("Login Pepeneo exitoso", response);
                                localStorage.setItem('is_admin', data[0].esGA);
                                localStorage.setItem('user', $scope.credenciales.user);
                                localStorage.setItem('pass', $scope.credenciales.pass);
                                localStorage.setItem('moneda', "L");
                                localStorage.setItem('indexMoneda', 0);
                                localStorage.setItem('divisionDias', 20);
                                $ionicHistory.nextViewOptions({
                                    disableAnimate: true,
                                    disableBack: true
                                });
                                $scope.insertarProductos();
                                $ionicLoading.hide();
                                $state.go('app.home');
                            })
                            .catch(function (error) {
                                console.error("Error login Pepeneo", error);
                                $ionicLoading.hide();
                                alert(
                                    error?.data?.message ||
                                    'Credenciales inválidas en Pepeneo'
                                );
                            });
                        } else {
                            $ionicLoading.hide();
                            alert(
                                'Acceso denegado, Verifica usuarios, contraseña e ip'
                            );
                        }
                    })
                    .error(function (data, status, header, config) {
                        $ionicLoading.hide();
                        console.log(data);
                        alert('Error al conectar con el servidor ó seleccione servidor');
                    });
            } else {
                console.log('Debes llenar todos los campos');
                alert('Debes llenar todos los campos');
            }
        };
        $scope.$parent.clearFabs();
        $timeout(function () {
            $scope.$parent.hideHeader();
        }, 0);
        ionicMaterialInk.displayEffect();
        function ValidateIPaddress(ipaddress) {
            if (/^(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/.test(ipaddress)) {
                return (true)
            }
            return (false)
        }
        $scope.insertarProductos = function () {

            //if(navigator.connection.type!=Connection.NONE){
            //Vamos a preguntar si ya estan guardado los productos de lo contrario se halaran
            connexionDatabase();
            db.transaction(function (tx) {
                var query = "CREATE TABLE IF NOT EXISTS productos(id INTEGER Primary Key AUTOINCREMENT,cod_prod integer,nombre varchar(512),barcode varchar(512))"
                tx.executeSql(query, [], function (tx, result) {
                    var query = "SELECT * FROM productos LIMIT 1";
                    db.transaction(function (tx) {
                        tx.executeSql(query, [], function (tx, result) {
                            if (result.rows.length == 0) {

                                if (localStorage.getItem("desarrollo") == 1) {
                                    var path = getServerPath() + 'motorista/productos_pepeneo?tipo=1';
                                } else {
                                    var path = getServerPath() + '&action=obtenerProductos&format=json';
                                }
                                $ionicLoading.show();
                                $http.get(path).success(function (response) {
                                    $ionicLoading.hide();
                                    if (typeof (response) == 'string') {
                                        var mensaje = response.split(":")
                                        alert(mensaje[0])
                                    } else {
                                        var query = "INSERT INTO productos (cod_prod,nombre,barcode) VALUES ('" + response[0].id + "','" + unescape(response[0].Nombre).replace(/['&]/g, '') + "','" + unescape(response[0].barcode).replace(/['&]/g, '') + "')";
                                        for (var i = 1; i < response.length; i++) {
                                            //\u0027 = '
                                            //\u0026 = &

                                            var nombre = escape(response[i].Nombre);
                                            query = query + ",('" + response[i].id + "','" + unescape(response[i].Nombre).replace(/['&]/g, '') + "','" + unescape(response[i].barcode).replace(/['&]/g, '') + "')";
                                        }

                                        ExcQuery(query, function () {
                                            $ionicLoading.hide();
                                            console.log('OK');
                                            //alert('Agrego los datos');
                                        }, function (err) {
                                            $ionicLoading.hide();
                                            alert(err)
                                        })
                                    }
                                }).error(function (error) {
                                    $ionicLoading.hide();
                                    alert('Error al obtener los productos');
                                    $scope.ventas.length = 0;

                                });
                            }
                        }, function (tx, error) { console.log(error) });
                    });
                }, function (tx, error) { console.log(error) });
            });
            //}
        }

    })