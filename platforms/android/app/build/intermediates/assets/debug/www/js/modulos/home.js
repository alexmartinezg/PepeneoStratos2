angular.module('home.controllers', ['ngCordova'])
    .controller('homeCtrl', function ($scope, $stateParams, $timeout, $ionicPopup, $ionicLoading, ionicMaterialMotion, $http, $state) {
        $scope.$parent.showHeader();
        $scope.$parent.clearFabs();
        $scope.isExpanded = false;

        $scope.$parent.setExpanded(false);
        $scope.$parent.setHeaderFab(false);
        if (localStorage.getItem('user') == null) {
            $state.go('app.login');
        }
        if (localStorage.getItem('db') == null) {
            CreateDatabase();
        } else {
            console.log('defined:' + localStorage.getItem('db'))
        }

        $scope.$on('$ionicView.enter', function (e) {
            $scope.options = monedaOpciones()
            $scope.divisionDias = localStorage.getItem("divisionDias")
            $scope.selectedOption = $scope.options[localStorage.getItem('indexMoneda')];
        });

        $scope.CambioMoneda = function (valor) {
            localStorage.setItem('indexMoneda', $scope.options.indexOf(valor))
            localStorage.setItem('moneda', valor.value)
        }

        $scope.changeDias = function (valor) {
            localStorage.setItem('divisionDias', valor)
        }

        $scope.actualizando = false;
        $scope.progresoDescarga = 0;

        $scope.actualizarApp = function () {
            if (!window.cordova || !window.FileTransfer || !cordova.plugins || !cordova.plugins.fileOpener2) {
                $ionicPopup.alert({
                    title: 'Error',
                    template: 'Plugins de descarga/instalación no disponibles.'
                });
                return;
            }

            var baseUrl = 'https://pepeneo.3c.group/apk/prod/';
            $scope.actualizando = true;
            $scope.progresoDescarga = 0;

            $ionicLoading.show({
                template: '<ion-spinner icon="crescent"></ion-spinner><br>Buscando actualización...'
            });

            $http.get(baseUrl + '?t=' + new Date().getTime()).then(function (response) {
                var html = response.data;
                var match = html.match(/href=["']([^"']+\.apk)["']/i);

                if (!match || !match[1]) {
                    $ionicLoading.hide();
                    $scope.actualizando = false;
                    $ionicPopup.alert({
                        title: 'Sin actualizaciones',
                        template: 'No se encontró ningún archivo APK en el servidor.'
                    });
                    return;
                }

                var apkHref = match[1];
                var apkUrl = apkHref.indexOf('http') === 0
                    ? apkHref
                    : baseUrl + apkHref.replace(/^\/+/, '');

                var targetPath = cordova.file.externalCacheDirectory + 'pepeneo_update.apk';
                var fileTransfer = new FileTransfer();

                fileTransfer.onprogress = function (progressEvent) {
                    if (progressEvent.lengthComputable) {
                        $timeout(function () {
                            $scope.progresoDescarga = Math.round((progressEvent.loaded / progressEvent.total) * 100);
                            $ionicLoading.show({
                                template: '<ion-spinner icon="crescent"></ion-spinner><br>Descargando APK: ' + $scope.progresoDescarga + '%'
                            });
                        });
                    }
                };

                fileTransfer.download(
                    encodeURI(apkUrl),
                    targetPath,
                    function (entry) {
                        $ionicLoading.hide();
                        $scope.actualizando = false;

                        cordova.plugins.fileOpener2.open(
                            entry.toURL(),
                            'application/vnd.android.package-archive',
                            {
                                error: function (e) {
                                    $ionicPopup.alert({
                                        title: 'Error al instalar',
                                        template: 'Código: ' + e.status + ' - ' + e.message
                                    });
                                },
                                success: function () {}
                            }
                        );
                    },
                    function (error) {
                        $ionicLoading.hide();
                        $scope.actualizando = false;
                        $ionicPopup.alert({
                            title: 'Error de descarga',
                            template: 'No se pudo descargar el APK. Código: ' + error.code
                        });
                    },
                    true
                );
            }, function (err) {
                $ionicLoading.hide();
                $scope.actualizando = false;
                $ionicPopup.alert({
                    title: 'Error de conexión',
                    template: 'No se pudo conectar con el servidor (' + (err.status || 'sin red') + ').'
                });
            });
        };
    })